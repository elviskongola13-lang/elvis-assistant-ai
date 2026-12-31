package com.elvisai.chat.data.remote

import com.elvisai.chat.data.model.ApiStatusDto
import com.elvisai.chat.data.model.ChatRequestDto
import com.elvisai.chat.data.model.ChatRequestMessageDto
import com.elvisai.chat.data.model.ChatResponseDto
import com.elvisai.chat.data.model.CreditSummaryDto
import com.elvisai.chat.data.model.ImageRequestDto
import com.elvisai.chat.data.model.ImageResponseDto
import com.elvisai.chat.data.model.ServerTimeDto
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

sealed class ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>()
    data class Error(
        val message: String,
        val statusCode: Int? = null,
        val code: String? = null,
        val errorScope: String? = null,
        val retryAfterSeconds: Int? = null,
        val credits: CreditSummaryDto? = null
    ) : ApiResult<Nothing>()
}

/**
 * Talks strictly to the hosted ELVIS AI HTTPS backend server.
 * Secret API keys (GEMINI_API_KEY, payment secrets) are NEVER stored in the Android app.
 */
class ElvisApiClient {

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(55, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .followRedirects(false)
        .build()

    private val blockedHosts = setOf("localhost", "127.0.0.1", "0.0.0.0", "10.0.2.2", "::1")

    fun validateHttpsBaseUrl(rawUrl: String): String? {
        val cleaned = rawUrl.trim().trimEnd('/')
        val parsed = cleaned.toHttpUrlOrNull() ?: return null
        if (parsed.scheme != "https") return null
        val hostLower = parsed.host.lowercase()
        if (hostLower.isBlank() || hostLower in blockedHosts || hostLower.endsWith(".local")) return null
        return "${parsed.scheme}://${parsed.host}${if (parsed.port != 443) ":${parsed.port}" else ""}${parsed.encodedPath.trimEnd('/')}"
    }

    private fun formatHttpError(url: String, statusCode: Int, serverMessage: String?, fallbackPrefix: String): String {
        if (!serverMessage.isNullOrBlank()) return serverMessage
        return when (statusCode) {
            404 -> "HTTP 404 from $url — the ELVIS AI backend server is not published or deployed at this URL yet. Publish the app (or set your live HTTPS production URL in Settings > Backend Server)."
            301, 302, 303, 307, 308 -> "HTTP $statusCode redirect from $url — this looks like a private login/preview URL (such as ais-dev). Use your published public HTTPS production URL in Settings > Backend Server."
            else -> "$fallbackPrefix (HTTP $statusCode from $url)."
        }
    }

    suspend fun getStatus(baseUrl: String): ApiResult<ApiStatusDto> = withContext(Dispatchers.IO) {
        val safeBase = validateHttpsBaseUrl(baseUrl)
            ?: return@withContext ApiResult.Error("Backend server URL must be a public https:// address (localhost/127.0.0.1 are not allowed).")
        val endpoint = "$safeBase/api/status"

        val request = Request.Builder()
            .url(endpoint)
            .get()
            .header("Accept", "application/json")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    return@withContext ApiResult.Error(
                        message = formatHttpError(endpoint, response.code, extractErrorMessage(body), "ELVIS AI status check failed"),
                        statusCode = response.code
                    )
                }
                ApiResult.Success(json.decodeFromString<ApiStatusDto>(body))
            }
        }.getOrElse { ex ->
            ApiResult.Error(friendlyNetworkError(ex))
        }
    }

    suspend fun getServerTime(baseUrl: String): ApiResult<ServerTimeDto> = withContext(Dispatchers.IO) {
        val safeBase = validateHttpsBaseUrl(baseUrl)
            ?: return@withContext ApiResult.Error("Backend server URL must be a public https:// address (localhost/127.0.0.1 are not allowed).")
        val endpoint = "$safeBase/api/server-time"

        val request = Request.Builder()
            .url(endpoint)
            .get()
            .header("Accept", "application/json")
            .header("Cache-Control", "no-store")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    return@withContext ApiResult.Error(
                        message = formatHttpError(endpoint, response.code, extractErrorMessage(body), "Could not sync Tanzania server time"),
                        statusCode = response.code
                    )
                }
                ApiResult.Success(json.decodeFromString<ServerTimeDto>(body))
            }
        }.getOrElse { ex ->
            ApiResult.Error(friendlyNetworkError(ex))
        }
    }

    suspend fun getCredits(baseUrl: String, bearerToken: String): ApiResult<CreditSummaryDto> =
        withContext(Dispatchers.IO) {
            val safeBase = validateHttpsBaseUrl(baseUrl)
                ?: return@withContext ApiResult.Error("Backend server URL must be a public https:// address (localhost/127.0.0.1 are not allowed).")
            val endpoint = "$safeBase/api/credits"

            val request = Request.Builder()
                .url(endpoint)
                .get()
                .header("Accept", "application/json")
                .header("Authorization", "Bearer $bearerToken")
                .build()

            runCatching {
                client.newCall(request).execute().use { response ->
                    val body = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        val msg = formatHttpError(endpoint, response.code, extractErrorMessage(body), "Could not load daily image credits")
                        return@withContext ApiResult.Error(msg, response.code)
                    }
                    ApiResult.Success(json.decodeFromString<CreditSummaryDto>(body))
                }
            }.getOrElse { ex ->
                ApiResult.Error(friendlyNetworkError(ex))
            }
        }

    suspend fun sendChat(
        baseUrl: String,
        messages: List<ChatRequestMessageDto>,
        languageHint: String,
        useSearch: Boolean
    ): ApiResult<ChatResponseDto> = withContext(Dispatchers.IO) {
        val safeBase = validateHttpsBaseUrl(baseUrl)
            ?: return@withContext ApiResult.Error("Backend server URL must be a public https:// address (localhost/127.0.0.1 are not allowed).")
        val endpoint = "$safeBase/api/chat"

        val payload = ChatRequestDto(
            messages = messages.takeLast(80),
            languageHint = languageHint,
            useSearch = useSearch,
            stream = false
        )
        val requestBody = json.encodeToString(payload).toRequestBody(jsonMediaType)

        val request = Request.Builder()
            .url(endpoint)
            .post(requestBody)
            .header("Accept", "application/json")
            .header("Content-Type", "application/json")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                val decoded = runCatching { json.decodeFromString<ChatResponseDto>(body) }.getOrNull()
                if (!response.isSuccessful) {
                    return@withContext ApiResult.Error(
                        message = formatHttpError(endpoint, response.code, decoded?.error, "ELVIS AI server returned an error"),
                        statusCode = response.code,
                        code = decoded?.code
                    )
                }
                if (decoded == null || decoded.text.isBlank()) {
                    return@withContext ApiResult.Error("Received an empty response from ELVIS AI. Please retry.")
                }
                ApiResult.Success(decoded)
            }
        }.getOrElse { ex ->
            ApiResult.Error(friendlyNetworkError(ex))
        }
    }

    suspend fun generateImage(
        baseUrl: String,
        prompt: String,
        aspectRatio: String,
        bearerToken: String?
    ): ApiResult<ImageResponseDto> = withContext(Dispatchers.IO) {
        val safeBase = validateHttpsBaseUrl(baseUrl)
            ?: return@withContext ApiResult.Error("Backend server URL must be a public https:// address (localhost/127.0.0.1 are not allowed).")
        val endpoint = "$safeBase/api/images"

        if (bearerToken.isNullOrBlank()) {
            return@withContext ApiResult.Error(
                message = "Image generation requires a signed-in ELVIS AI account token so daily credits (4/day Tanzania time) are enforced on the server. Add your session token in Settings or use the ELVIS AI web app to sign in with Google.",
                statusCode = 401,
                code = "UNAUTHORIZED"
            )
        }

        val payload = ImageRequestDto(prompt = prompt.trim(), aspectRatio = aspectRatio, count = 1)
        val requestBody = json.encodeToString(payload).toRequestBody(jsonMediaType)

        val request = Request.Builder()
            .url(endpoint)
            .post(requestBody)
            .header("Accept", "application/json")
            .header("Content-Type", "application/json")
            .header("Authorization", "Bearer $bearerToken")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                val decoded = runCatching { json.decodeFromString<ImageResponseDto>(body) }.getOrNull()
                if (!response.isSuccessful) {
                    return@withContext ApiResult.Error(
                        message = formatHttpError(
                            endpoint,
                            response.code,
                            decoded?.error,
                            "Image provider error (daily credits were NOT used)"
                        ),
                        statusCode = response.code,
                        code = decoded?.code,
                        errorScope = decoded?.errorScope,
                        retryAfterSeconds = decoded?.retryAfterSeconds,
                        credits = decoded?.credits
                    )
                }
                if (decoded == null || decoded.images.isEmpty() || decoded.images.first().url.isBlank()) {
                    return@withContext ApiResult.Error(
                        message = "The server did not return a valid image. Your daily credits were NOT used.",
                        statusCode = 502
                    )
                }
                ApiResult.Success(decoded)
            }
        }.getOrElse { ex ->
            ApiResult.Error(friendlyNetworkError(ex))
        }
    }

    private fun extractErrorMessage(body: String): String? =
        runCatching { json.decodeFromString<ChatResponseDto>(body).error }.getOrNull()?.takeIf { it.isNotBlank() }

    private fun friendlyNetworkError(error: Throwable): String {
        val detail = error.message?.take(120).orEmpty()
        return when (error) {
            is IOException -> "Network error reaching the ELVIS AI server. Check your internet connection and verify the server URL in Settings."
            else -> "Unexpected request error${if (detail.isNotBlank()) ": $detail" else "."}"
        }
    }
}
