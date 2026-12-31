package com.elvisai.chat.voice

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.elvisai.chat.data.model.LanguagePreference
import com.elvisai.chat.data.model.VoiceLanguagePreference
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.Locale
import java.util.UUID

/**
 * Native Android TextToSpeech wrapper with automatic Kiswahili/English detection
 * and Markdown cleanup for natural spoken ELVIS AI answers.
 */
class AndroidTtsHelper(context: Context) : TextToSpeech.OnInitListener {

    private val tts = TextToSpeech(context.applicationContext, this)

    private val _ready = MutableStateFlow(false)
    val ready: StateFlow<Boolean> = _ready.asStateFlow()

    private val _speakingMessageId = MutableStateFlow<String?>(null)
    val speakingMessageId: StateFlow<String?> = _speakingMessageId.asStateFlow()

    private val _swahiliAvailable = MutableStateFlow(false)
    val swahiliAvailable: StateFlow<Boolean> = _swahiliAvailable.asStateFlow()

    private val _englishAvailable = MutableStateFlow(false)
    val englishAvailable: StateFlow<Boolean> = _englishAvailable.asStateFlow()

    private val swahiliMarkers = setOf(
        "habari", "asante", "tafadhali", "karibu", "samahani", "ndiyo", "hapana", "sana",
        "lakini", "kwamba", "kuhusu", "mambo", "hujambo", "salama", "nzuri", "vizuri",
        "sasa", "hii", "hiyo", "kwa", "nina", "una", "ana", "tuna", "wana", "katika",
        "kwenye", "baada", "kabla", "pamoja", "wakati", "sababu", "elimu", "shule",
        "mfano", "hatua", "jibu", "swali", "ujumbe", "unaweza", "kiswahili", "tanzania"
    )

    override fun onInit(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            _ready.value = false
            return
        }
        val swStatus = tts.isLanguageAvailable(Locale("sw", "TZ"))
        val swKeStatus = tts.isLanguageAvailable(Locale("sw", "KE"))
        val enStatus = tts.isLanguageAvailable(Locale.US)
        _swahiliAvailable.value = swStatus >= TextToSpeech.LANG_AVAILABLE || swKeStatus >= TextToSpeech.LANG_AVAILABLE
        _englishAvailable.value = enStatus >= TextToSpeech.LANG_AVAILABLE

        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = Unit
            override fun onDone(utteranceId: String?) {
                _speakingMessageId.value = null
            }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                _speakingMessageId.value = null
            }
        })
        _ready.value = true
    }

    fun resolveSpeechLocale(
        text: String,
        preference: VoiceLanguagePreference,
        chatLanguage: LanguagePreference
    ): Locale = when (preference) {
        VoiceLanguagePreference.SW_TZ -> Locale("sw", "TZ")
        VoiceLanguagePreference.EN_US -> Locale.US
        VoiceLanguagePreference.AUTO -> {
            val tokens = text.lowercase().replace(Regex("[^a-z\\s]"), " ").split(Regex("\\s+"))
            val swHits = tokens.count { it in swahiliMarkers }
            if (swHits >= 2 || (swHits >= 1 && chatLanguage == LanguagePreference.SW)) {
                Locale("sw", "TZ")
            } else {
                Locale.US
            }
        }
    }

    fun speak(
        messageId: String,
        rawText: String,
        voicePreference: VoiceLanguagePreference,
        chatLanguage: LanguagePreference
    ): String? {
        if (!_ready.value) {
            return "Text-to-speech engine is still starting. Please try again in a moment."
        }
        val clean = stripMarkdownForSpeech(rawText)
        if (clean.isBlank()) return "Nothing to read aloud."

        val locale = resolveSpeechLocale(clean, voicePreference, chatLanguage)
        val availability = tts.isLanguageAvailable(locale)
        var fallbackNote: String? = null
        if (availability >= TextToSpeech.LANG_AVAILABLE) {
            tts.language = locale
        } else if (locale.language == "sw") {
            tts.language = Locale.US
            fallbackNote = "Kiswahili voice pack is not installed on this phone — reading with English voice."
        } else {
            tts.language = Locale.getDefault()
        }

        _speakingMessageId.value = messageId
        val utteranceId = "${messageId}_${UUID.randomUUID()}"
        tts.speak(clean.take(3900), TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        return fallbackNote
    }

    fun stop() {
        runCatching { tts.stop() }
        _speakingMessageId.value = null
    }

    fun shutdown() {
        stop()
        runCatching { tts.shutdown() }
    }

    private fun stripMarkdownForSpeech(markdown: String): String =
        markdown
            .replace(Regex("```[\\s\\S]*?```"), " Code block omitted. ")
            .replace(Regex("`([^`]+)`"), "$1")
            .replace(Regex("\\[([^\\]]+)]\\(https?://[^)]+\\)"), "$1")
            .replace(Regex("https?://\\S+"), "")
            .replace(Regex("(?m)^\\s{0,3}#{1,6}\\s+"), "")
            .replace(Regex("(?m)^\\s*>\\s?"), "")
            .replace(Regex("(\\*\\*|__|\\*|_|~~)"), "")
            .replace(Regex("(?m)^\\s*[-*+]\\s+"), "")
            .replace("|", ", ")
            .replace(Regex("\\s+"), " ")
            .trim()
}
