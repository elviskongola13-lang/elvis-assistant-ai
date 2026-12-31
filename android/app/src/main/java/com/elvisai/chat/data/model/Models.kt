package com.elvisai.chat.data.model

import kotlinx.serialization.Serializable

enum class ThemeMode(val key: String, val label: String) {
    DARK("dark", "Dark"),
    LIGHT("light", "Light");

    companion object {
        fun fromKey(key: String?): ThemeMode = entries.firstOrNull { it.key == key } ?: DARK
    }
}

enum class LanguagePreference(val key: String, val label: String) {
    AUTO("auto", "Auto"),
    EN("en", "English"),
    SW("sw", "Kiswahili");

    companion object {
        fun fromKey(key: String?): LanguagePreference = entries.firstOrNull { it.key == key } ?: AUTO
    }
}

enum class VoiceLanguagePreference(val key: String, val label: String) {
    AUTO("auto", "Automatic"),
    SW_TZ("sw-TZ", "Kiswahili"),
    EN_US("en-US", "English");

    companion object {
        fun fromKey(key: String?): VoiceLanguagePreference =
            entries.firstOrNull { it.key == key } ?: AUTO
    }
}

enum class ImageAspectRatio(val value: String, val label: String) {
    SQUARE("1:1", "Square 1:1"),
    WIDE("16:9", "Wide 16:9"),
    MOBILE("9:16", "Mobile 9:16"),
    CLASSIC("4:3", "Classic 4:3"),
    PORTRAIT("3:4", "Portrait 3:4")
}

@Serializable
data class GroundingSourceDto(
    val title: String = "",
    val url: String = ""
)

@Serializable
data class ApiStatusDto(
    val configured: Boolean = false,
    val textModel: String = "gemini-3.5-flash-lite",
    val textModelLabel: String = "Gemini 3.5 Flash Lite",
    val textReady: Boolean = false,
    val imageEnabled: Boolean = true,
    val imageProvider: String? = "pollinations-classic",
    val imageModel: String? = null,
    val imageModelLabel: String = "Pollinations Classic (Free)",
    val imageCooldownSeconds: Int = 0,
    val message: String = ""
)

@Serializable
data class ServerTimeDto(
    val nowMs: Long = 0L,
    val timezone: String = "Africa/Dar_es_Salaam",
    val dateKey: String = "",
    val nextResetMs: Long = 0L,
    val freeDailyLimit: Int = 4,
    val proDailyLimit: Int = 50
)

@Serializable
data class CreditSummaryDto(
    val plan: String = "free",
    val dateKey: String = "",
    val usedImages: Int = 0,
    val remaining: Int = 4,
    val limit: Int = 4,
    val nextResetMs: Long = 0L,
    val charged: Int? = null,
    val nowMs: Long? = null,
    val timezone: String? = null,
    val imageCooldownSeconds: Int? = null
)

@Serializable
data class ChatRequestMessageDto(
    val role: String,
    val content: String
)

@Serializable
data class ChatRequestDto(
    val messages: List<ChatRequestMessageDto>,
    val languageHint: String = "auto",
    val useSearch: Boolean = false,
    val stream: Boolean = false
)

@Serializable
data class ChatResponseDto(
    val text: String = "",
    val model: String = "gemini-3.5-flash-lite",
    val sources: List<GroundingSourceDto> = emptyList(),
    val code: String? = null,
    val error: String? = null
)

@Serializable
data class ImageRequestDto(
    val prompt: String,
    val aspectRatio: String = "1:1",
    val count: Int = 1
)

@Serializable
data class GeneratedImagePayloadDto(
    val url: String = "",
    val mimeType: String = "image/jpeg"
)

@Serializable
data class ImageResponseDto(
    val images: List<GeneratedImagePayloadDto> = emptyList(),
    val model: String? = null,
    val providerModelUsed: String? = null,
    val aspectRatio: String = "1:1",
    val cooldownSeconds: Int = 0,
    val retryAfterSeconds: Int? = null,
    val credits: CreditSummaryDto? = null,
    val code: String? = null,
    val errorScope: String? = null,
    val error: String? = null
)

data class ChatMessage(
    val id: String,
    val conversationId: String,
    val role: String,
    val content: String,
    val createdAt: Long,
    val sources: List<GroundingSourceDto> = emptyList(),
    val isError: Boolean = false
)

data class ConversationSummary(
    val id: String,
    val title: String,
    val updatedAt: Long,
    val messageCount: Int,
    val preview: String
)

data class GeneratedImageItem(
    val id: String,
    val prompt: String,
    val localPath: String,
    val aspectRatio: String,
    val createdAt: Long
)

data class VoiceSettings(
    val autoSpeak: Boolean = false,
    val language: VoiceLanguagePreference = VoiceLanguagePreference.AUTO
)
