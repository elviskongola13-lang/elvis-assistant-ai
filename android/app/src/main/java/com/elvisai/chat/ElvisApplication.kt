package com.elvisai.chat

import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.disk.DiskCache
import coil.memory.MemoryCache

/**
 * Configures lightweight Coil image caching tuned for Samsung Galaxy A06 (4GB RAM / 64GB storage).
 */
class ElvisApplication : Application(), ImageLoaderFactory {
    override fun newImageLoader(): ImageLoader {
        return ImageLoader.Builder(this)
            .memoryCache {
                MemoryCache.Builder(this)
                    .maxSizePercent(0.15)
                    .build()
            }
            .diskCache {
                DiskCache.Builder()
                    .directory(cacheDir.resolve("elvis_image_cache"))
                    .maxSizeBytes(48L * 1024L * 1024L) // 48 MB cap
                    .build()
            }
            .crossfade(true)
            .build()
    }
}
