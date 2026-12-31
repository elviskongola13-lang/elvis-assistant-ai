package com.elvisai.chat.voice

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Native Android microphone speech-to-text helper supporting Kiswahili (sw-TZ) and English (en-US).
 */
class AndroidSpeechHelper(private val context: Context) {

    private var recognizer: SpeechRecognizer? = null

    private val _isListening = MutableStateFlow(false)
    val isListening: StateFlow<Boolean> = _isListening.asStateFlow()

    private val _partialText = MutableStateFlow("")
    val partialText: StateFlow<String> = _partialText.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    fun isAvailable(): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

    fun clearError() {
        _errorMessage.value = null
    }

    fun startListening(languageTag: String, onFinalText: (String) -> Unit) {
        if (!isAvailable()) {
            _errorMessage.value =
                "Speech recognition service is not installed or enabled on this device. Install or update Google Speech Services in Play Store, or type normally."
            return
        }

        stop()
        _errorMessage.value = null
        _partialText.value = ""

        val instance = SpeechRecognizer.createSpeechRecognizer(context)
        recognizer = instance

        instance.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {
                _isListening.value = true
            }

            override fun onBeginningOfSpeech() {
                _isListening.value = true
            }

            override fun onRmsChanged(rmsdB: Float) = Unit
            override fun onBufferReceived(buffer: ByteArray?) = Unit

            override fun onEndOfSpeech() {
                _isListening.value = false
            }

            override fun onError(error: Int) {
                _isListening.value = false
                _partialText.value = ""
                val msg = mapError(error)
                if (msg != null) {
                    _errorMessage.value = msg
                }
            }

            override fun onResults(results: Bundle?) {
                _isListening.value = false
                val text = results
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
                _partialText.value = ""
                if (text.isNotEmpty()) {
                    onFinalText(text)
                }
            }

            override fun onPartialResults(partialResults: Bundle?) {
                val partial = partialResults
                    ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    ?.firstOrNull()
                    ?.trim()
                    .orEmpty()
                _partialText.value = partial
            }

            override fun onEvent(eventType: Int, params: Bundle?) = Unit
        })

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, languageTag)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }

        runCatching {
            instance.startListening(intent)
        }.onFailure {
            _isListening.value = false
            _errorMessage.value = "Could not start microphone listening. Please verify microphone permission and try again."
        }
    }

    fun stop() {
        runCatching {
            recognizer?.stopListening()
            recognizer?.cancel()
            recognizer?.destroy()
        }
        recognizer = null
        _isListening.value = false
        _partialText.value = ""
    }

    fun destroy() {
        stop()
    }

    private fun mapError(error: Int): String? = when (error) {
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
            "Microphone permission is denied. Allow Microphone for ELVIS AI in Android Settings > Apps > ELVIS AI > Permissions."
        SpeechRecognizer.ERROR_NO_MATCH ->
            "No clear speech was detected. Tap the microphone and speak closer to your phone."
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
            "Listening timed out before speech was detected. Please try again."
        SpeechRecognizer.ERROR_AUDIO ->
            "Audio recording error. Check that no other app or call is using the microphone."
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
            "Voice recognition needs an internet connection on this device."
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY ->
            "Speech recognizer is busy. Wait a moment and tap the mic again."
        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
            "The selected voice language is not downloaded on this device. Switch language in Voice Settings or download it in Android Speech Services."
        SpeechRecognizer.ERROR_CLIENT -> null
        else -> "Voice input stopped (code $error). You can keep typing normally."
    }
}
