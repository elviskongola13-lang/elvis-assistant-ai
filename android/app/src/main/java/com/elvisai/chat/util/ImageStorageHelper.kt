package com.elvisai.chat.util

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

/**
 * Handles saving generated images cleanly inside app filesDir (avoiding bloated SQLite blobs
 * on 4GB RAM / 64GB storage phones like Samsung Galaxy A06) and exporting to Android 14+ Gallery.
 */
object ImageStorageHelper {

    private const val IMAGES_DIR_NAME = "generated_images"
    private const val MAX_IMAGE_BYTES = 12 * 1024 * 1024
    private const val MAX_DECODE_DIMENSION = 1600

    suspend fun saveDataUriToInternalFile(
        context: Context,
        imageId: String,
        dataUri: String
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val commaIndex = dataUri.indexOf(',')
            require(dataUri.startsWith("data:image/") && commaIndex > 0) {
                "Unsupported image payload."
            }
            val meta = dataUri.substring(5, commaIndex).lowercase()
            val base64Part = dataUri.substring(commaIndex + 1)
            val bytes = Base64.decode(base64Part, Base64.DEFAULT)
            require(bytes.size in 1024..MAX_IMAGE_BYTES) {
                "Image size is out of safe bounds."
            }

            val dir = File(context.filesDir, IMAGES_DIR_NAME).apply { mkdirs() }
            val safeId = imageId.replace(Regex("[^a-zA-Z0-9_-]"), "").take(64)
            val ext = when {
                meta.contains("png") -> "png"
                meta.contains("webp") -> "webp"
                else -> "jpg"
            }
            val target = File(dir, "$safeId.$ext")

            // Decode with bounded size to prevent memory spikes on 4GB RAM devices
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            val sampleSize = computeSampleSize(bounds.outWidth, bounds.outHeight, MAX_DECODE_DIMENSION)

            if (sampleSize <= 1 && (ext == "jpg" || ext == "png" || ext == "webp")) {
                FileOutputStream(target).use { it.write(bytes) }
            } else {
                val decoded = BitmapFactory.decodeByteArray(
                    bytes,
                    0,
                    bytes.size,
                    BitmapFactory.Options().apply { inSampleSize = sampleSize }
                ) ?: error("Could not decode image data.")
                val format = if (ext == "png") Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG
                FileOutputStream(target).use { out ->
                    decoded.compress(format, 90, out)
                }
                decoded.recycle()
            }
            target.absolutePath
        }
    }

    suspend fun exportToGallery(context: Context, localPath: String, fileLabel: String): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                val source = File(localPath)
                require(source.exists()) { "Image file no longer exists on device." }

                val mime = when (source.extension.lowercase()) {
                    "png" -> "image/png"
                    "webp" -> "image/webp"
                    else -> "image/jpeg"
                }
                val safeName = fileLabel
                    .replace(Regex("[^a-zA-Z0-9_-]"), "_")
                    .take(40)
                    .ifBlank { "elvis_ai_image" }
                val fileName = "${safeName}_${System.currentTimeMillis()}.${source.extension.ifBlank { "jpg" }}"

                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                    put(MediaStore.Images.Media.MIME_TYPE, mime)
                    put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/ELVIS AI")
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }

                val resolver = context.contentResolver
                val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: error("Could not create Gallery entry.")

                try {
                    resolver.openOutputStream(uri)?.use { output ->
                        source.inputStream().use { input -> input.copyTo(output) }
                    } ?: error("Could not open Gallery output stream.")

                    values.clear()
                    values.put(MediaStore.Images.Media.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                } catch (e: Exception) {
                    resolver.delete(uri, null, null)
                    throw e
                }
                "Saved to Pictures/ELVIS AI/$fileName"
            }
        }

    fun deleteFileSafely(context: Context, localPath: String) {
        runCatching {
            val base = File(context.filesDir, IMAGES_DIR_NAME).canonicalFile
            val target = File(localPath).canonicalFile
            if (target.path.startsWith(base.path + File.separator) && target.exists()) {
                target.delete()
            }
        }
    }

    private fun computeSampleSize(width: Int, height: Int, maxDim: Int): Int {
        var sample = 1
        while (width / sample > maxDim || height / sample > maxDim) {
            sample *= 2
        }
        return sample
    }
}
