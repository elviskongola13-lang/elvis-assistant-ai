package com.elvisai.chat.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.elvisai.chat.BuildConfig
import com.elvisai.chat.data.local.AppPreferences
import com.elvisai.chat.data.local.ConversationEntity
import com.elvisai.chat.data.local.ElvisDatabase
import com.elvisai.chat.data.local.GeneratedImageEntity
import com.elvisai.chat.data.local.MessageEntity
import com.elvisai.chat.data.local.PreferencesRepository
import com.elvisai.chat.data.local.SecureTokenStore
import com.elvisai.chat.data.model.ApiStatusDto
import com.elvisai.chat.data.model.ChatMessage
import com.elvisai.chat.data.model.ChatRequestMessageDto
import com.elvisai.chat.data.model.ConversationSummary
import com.elvisai.chat.data.model.CreditSummaryDto
import com.elvisai.chat.data.model.GeneratedImageItem
import com.elvisai.chat.data.model.GroundingSourceDto
import com.elvisai.chat.data.model.ImageAspectRatio
import com.elvisai.chat.data.model.LanguagePreference
import com.elvisai.chat.data.model.ThemeMode
import com.elvisai.chat.data.model.VoiceLanguagePreference
import com.elvisai.chat.data.model.VoiceSettings
import com.elvisai.chat.data.remote.ApiResult
import com.elvisai.chat.data.remote.ElvisApiClient
import com.elvisai.chat.util.CreditTimeHelper
import com.elvisai.chat.util.ImageStorageHelper
import com.elvisai.chat.voice.AndroidSpeechHelper
import com.elvisai.chat.voice.AndroidTtsHelper
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

class ElvisViewModel(application: Application) : AndroidViewModel(application) {

    private val json = Json { ignoreUnknownKeys = true }
    private val dao = ElvisDatabase.getInstance(application).elvisDao()
    private val prefsRepo = PreferencesRepository(application)
    private val tokenStore = SecureTokenStore(application)
    private val apiClient = ElvisApiClient()

    val speechHelper = AndroidSpeechHelper(application)
    val ttsHelper = AndroidTtsHelper(application)

    val preferences: StateFlow<AppPreferences> = prefsRepo.preferencesFlow.stateIn(
        scope = viewModelScope,
        started = SharingStarted.Eagerly,
        initialValue = AppPreferences()
    )

    val conversations: StateFlow<List<ConversationSummary>> = dao.observeConversations()
        .map { rows ->
            rows.map { row ->
                ConversationSummary(
                    id = row.id,
                    title = row.title,
                    updatedAt = row.updatedAt,
                    messageCount = row.messageCount,
                    preview = row.preview?.replace('\n', ' ')?.take(100).orEmpty()
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val savedImages: StateFlow<List<GeneratedImageItem>> = dao.observeImages()
        .map { rows ->
            rows.map { row ->
                GeneratedImageItem(
                    id = row.id,
                    prompt = row.prompt,
                    localPath = row.localPath,
                    aspectRatio = row.aspectRatio,
                    createdAt = row.createdAt
                )
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _activeConversationId = MutableStateFlow<String?>(null)
    val activeConversationId: StateFlow<String?> = _activeConversationId.asStateFlow()

    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val activeMessages: StateFlow<List<ChatMessage>> = _activeConversationId
        .flatMapLatest { id ->
            if (id == null) flowOf(emptyList())
            else dao.observeMessages(id).map { list ->
                list.map { entity ->
                    ChatMessage(
                        id = entity.id,
                        conversationId = entity.conversationId,
                        role = entity.role,
                        content = entity.content,
                        createdAt = entity.createdAt,
                        sources = runCatching {
                            json.decodeFromString<List<GroundingSourceDto>>(entity.sourcesJson)
                        }.getOrDefault(emptyList()),
                        isError = entity.isError
                    )
                }
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _isChatGenerating = MutableStateFlow(false)
    val isChatGenerating: StateFlow<Boolean> = _isChatGenerating.asStateFlow()

    private val _isImageGenerating = MutableStateFlow(false)
    val isImageGenerating: StateFlow<Boolean> = _isImageGenerating.asStateFlow()

    private val _imageError = MutableStateFlow<String?>(null)
    val imageError: StateFlow<String?> = _imageError.asStateFlow()

    private val _imageCooldownSeconds = MutableStateFlow(0)
    val imageCooldownSeconds: StateFlow<Int> = _imageCooldownSeconds.asStateFlow()

    private val _apiStatus = MutableStateFlow<ApiStatusDto?>(null)
    val apiStatus: StateFlow<ApiStatusDto?> = _apiStatus.asStateFlow()

    private val _statusLoading = MutableStateFlow(false)
    val statusLoading: StateFlow<Boolean> = _statusLoading.asStateFlow()

    private val _creditSummary = MutableStateFlow<CreditSummaryDto?>(null)
    val creditSummary: StateFlow<CreditSummaryDto?> = _creditSummary.asStateFlow()

    private val _hasSessionToken = MutableStateFlow(tokenStore.hasBearerToken())
    val hasSessionToken: StateFlow<Boolean> = _hasSessionToken.asStateFlow()

    private val _nextResetMs = MutableStateFlow(CreditTimeHelper.nextTanzaniaMidnightMs())
    private val _serverClockOffsetMs = MutableStateFlow(0L)
    private val _resetCountdown = MutableStateFlow(
        CreditTimeHelper.formatCountdown(CreditTimeHelper.nextTanzaniaMidnightMs() - System.currentTimeMillis())
    )
    val resetCountdown: StateFlow<String> = _resetCountdown.asStateFlow()

    private val _pendingChatPrompt = MutableStateFlow<String?>(null)
    val pendingChatPrompt: StateFlow<String?> = _pendingChatPrompt.asStateFlow()

    private val _voiceNotice = MutableStateFlow<String?>(null)
    val voiceNotice: StateFlow<String?> = _voiceNotice.asStateFlow()

    private val _uiNotice = MutableStateFlow<String?>(null)
    val uiNotice: StateFlow<String?> = _uiNotice.asStateFlow()

    private var chatJob: Job? = null
    private var cooldownJob: Job? = null

    init {
        startResetClockLoop()
        refreshServerState()
    }

    private fun startResetClockLoop() {
        viewModelScope.launch {
            while (true) {
                val authoritativeNow = System.currentTimeMillis() + _serverClockOffsetMs.value
                val remaining = _nextResetMs.value - authoritativeNow
                if (remaining <= 0L) {
                    _nextResetMs.value = CreditTimeHelper.nextTanzaniaMidnightMs(authoritativeNow)
                    refreshCreditsIfSignedIn()
                }
                _resetCountdown.value = CreditTimeHelper.formatCountdown(remaining)
                delay(1000L)
            }
        }
    }

    fun refreshServerState() {
        viewModelScope.launch {
            _statusLoading.value = true
            val baseUrl = preferences.value.backendBaseUrl
            when (val statusRes = apiClient.getStatus(baseUrl)) {
                is ApiResult.Success -> {
                    _apiStatus.value = statusRes.data
                    if (statusRes.data.imageCooldownSeconds > 0) {
                        startCooldown(statusRes.data.imageCooldownSeconds)
                    }
                }
                is ApiResult.Error -> {
                    _apiStatus.value = ApiStatusDto(
                        configured = false,
                        imageEnabled = true,
                        message = statusRes.message
                    )
                }
            }
            when (val timeRes = apiClient.getServerTime(baseUrl)) {
                is ApiResult.Success -> {
                    if (timeRes.data.nowMs > 0L) {
                        _serverClockOffsetMs.value = timeRes.data.nowMs - System.currentTimeMillis()
                    }
                    if (timeRes.data.nextResetMs > 0L) {
                        _nextResetMs.value = timeRes.data.nextResetMs
                    }
                }
                is ApiResult.Error -> Unit
            }
            refreshCreditsIfSignedIn()
            _statusLoading.value = false
        }
    }

    private fun refreshCreditsIfSignedIn() {
        val token = tokenStore.getBearerToken() ?: return
        viewModelScope.launch {
            when (val res = apiClient.getCredits(preferences.value.backendBaseUrl, token)) {
                is ApiResult.Success -> {
                    _creditSummary.value = res.data
                    if (res.data.nextResetMs > 0L) _nextResetMs.value = res.data.nextResetMs
                    val cd = res.data.imageCooldownSeconds ?: 0
                    if (cd > 0) startCooldown(cd)
                }
                is ApiResult.Error -> Unit
            }
        }
    }

    fun consumePendingPrompt(): String? {
        val value = _pendingChatPrompt.value
        _pendingChatPrompt.value = null
        return value
    }

    fun queueChatPrompt(prompt: String) {
        _pendingChatPrompt.value = prompt
    }

    fun startNewChat() {
        chatJob?.cancel()
        _isChatGenerating.value = false
        _activeConversationId.value = null
        ttsHelper.stop()
    }

    fun openConversation(id: String) {
        chatJob?.cancel()
        _isChatGenerating.value = false
        _activeConversationId.value = id
        ttsHelper.stop()
    }

    fun deleteConversation(id: String) {
        viewModelScope.launch {
            dao.deleteConversation(id)
            if (_activeConversationId.value == id) {
                _activeConversationId.value = null
            }
        }
    }

    fun clearActiveConversation() {
        val id = _activeConversationId.value ?: return
        viewModelScope.launch {
            dao.clearConversationMessages(id)
            dao.touchConversation(id, System.currentTimeMillis())
        }
    }

    fun clearAllHistory() {
        viewModelScope.launch {
            dao.clearAllConversations()
            _activeConversationId.value = null
            _uiNotice.value = "Chat history cleared."
        }
    }

    fun sendChatMessage(rawText: String) {
        val text = rawText.trim()
        if (text.isEmpty() || _isChatGenerating.value) return

        val now = System.currentTimeMillis()
        val convId = _activeConversationId.value ?: "conv_${UUID.randomUUID()}".also {
            _activeConversationId.value = it
        }

        _isChatGenerating.value = true
        chatJob?.cancel()
        chatJob = viewModelScope.launch {
            val existingMessages = dao.getMessagesSnapshot(convId)
            if (existingMessages.isEmpty()) {
                val title = text.replace('\n', ' ').take(48).let {
                    if (text.length > 48) "$it..." else it
                }
                dao.upsertConversation(ConversationEntity(convId, title, now, now))
            } else {
                dao.touchConversation(convId, now)
            }

            val userMsg = MessageEntity(
                id = "msg_${UUID.randomUUID()}",
                conversationId = convId,
                role = "user",
                content = text,
                sourcesJson = "[]",
                isError = false,
                createdAt = now
            )
            dao.insertMessage(userMsg)

            val historyPayload = (existingMessages.filterNot { it.isError } + userMsg)
                .takeLast(80)
                .map { ChatRequestMessageDto(role = it.role, content = it.content) }

            val prefs = preferences.value
            val result = apiClient.sendChat(
                baseUrl = prefs.backendBaseUrl,
                messages = historyPayload,
                languageHint = prefs.language.key,
                useSearch = prefs.useSearch
            )

            val replyTime = System.currentTimeMillis()
            when (result) {
                is ApiResult.Success -> {
                    val replyId = "msg_${UUID.randomUUID()}"
                    dao.insertMessage(
                        MessageEntity(
                            id = replyId,
                            conversationId = convId,
                            role = "assistant",
                            content = result.data.text,
                            sourcesJson = json.encodeToString(result.data.sources),
                            isError = false,
                            createdAt = replyTime
                        )
                    )
                    dao.touchConversation(convId, replyTime)

                    if (prefs.voiceSettings.autoSpeak) {
                        val fallback = ttsHelper.speak(
                            messageId = replyId,
                            rawText = result.data.text,
                            voicePreference = prefs.voiceSettings.language,
                            chatLanguage = prefs.language
                        )
                        if (fallback != null) _voiceNotice.value = fallback
                    }
                }
                is ApiResult.Error -> {
                    dao.insertMessage(
                        MessageEntity(
                            id = "msg_${UUID.randomUUID()}",
                            conversationId = convId,
                            role = "assistant",
                            content = result.message,
                            sourcesJson = "[]",
                            isError = true,
                            createdAt = replyTime
                        )
                    )
                    dao.touchConversation(convId, replyTime)
                }
            }
            _isChatGenerating.value = false
        }
    }

    fun stopChatGeneration() {
        chatJob?.cancel()
        _isChatGenerating.value = false
    }

    fun generateImage(promptRaw: String, aspectRatio: ImageAspectRatio) {
        val prompt = promptRaw.trim()
        if (prompt.isEmpty() || _isImageGenerating.value) return

        _isImageGenerating.value = true
        _imageError.value = null

        viewModelScope.launch {
            val result = apiClient.generateImage(
                baseUrl = preferences.value.backendBaseUrl,
                prompt = prompt,
                aspectRatio = aspectRatio.value,
                bearerToken = tokenStore.getBearerToken()
            )
            when (result) {
                is ApiResult.Success -> {
                    result.data.credits?.let { _creditSummary.value = it }
                    val cd = result.data.cooldownSeconds
                    if (cd > 0) startCooldown(cd)

                    val imageId = "img_${UUID.randomUUID()}"
                    val saved = ImageStorageHelper.saveDataUriToInternalFile(
                        context = getApplication(),
                        imageId = imageId,
                        dataUri = result.data.images.first().url
                    )
                    saved.onSuccess { path ->
                        dao.insertImage(
                            GeneratedImageEntity(
                                id = imageId,
                                prompt = prompt,
                                localPath = path,
                                aspectRatio = aspectRatio.value,
                                createdAt = System.currentTimeMillis()
                            )
                        )
                        _uiNotice.value = "Image created and saved."
                    }.onFailure { err ->
                        _imageError.value = "Image arrived but could not be saved locally: ${err.message}"
                    }
                }
                is ApiResult.Error -> {
                    result.credits?.let { _creditSummary.value = it }
                    result.retryAfterSeconds?.takeIf { it > 0 }?.let { startCooldown(it) }
                    _imageError.value = result.message
                }
            }
            _isImageGenerating.value = false
        }
    }

    private fun startCooldown(seconds: Int) {
        _imageCooldownSeconds.value = maxOf(_imageCooldownSeconds.value, seconds)
        if (cooldownJob?.isActive == true) return
        cooldownJob = viewModelScope.launch {
            while (_imageCooldownSeconds.value > 0) {
                delay(1000L)
                _imageCooldownSeconds.value = (_imageCooldownSeconds.value - 1).coerceAtLeast(0)
            }
        }
    }

    fun deleteImage(item: GeneratedImageItem) {
        viewModelScope.launch {
            dao.deleteImage(item.id)
            ImageStorageHelper.deleteFileSafely(getApplication(), item.localPath)
        }
    }

    fun clearAllImages() {
        viewModelScope.launch {
            val paths = dao.getAllImagePaths()
            paths.forEach { ImageStorageHelper.deleteFileSafely(getApplication(), it) }
            dao.clearAllImages()
            _uiNotice.value = "Saved image gallery cleared."
        }
    }

    fun saveImageToGallery(item: GeneratedImageItem) {
        viewModelScope.launch {
            ImageStorageHelper.exportToGallery(getApplication(), item.localPath, item.prompt)
                .onSuccess { msg -> _uiNotice.value = msg }
                .onFailure { err -> _uiNotice.value = "Could not save image: ${err.message}" }
        }
    }

    fun setThemeMode(mode: ThemeMode) {
        viewModelScope.launch { prefsRepo.setThemeMode(mode) }
    }

    fun setLanguage(language: LanguagePreference) {
        viewModelScope.launch { prefsRepo.setLanguage(language) }
    }

    fun setUseSearch(enabled: Boolean) {
        viewModelScope.launch { prefsRepo.setUseSearch(enabled) }
    }

    fun setVoiceSettings(settings: VoiceSettings) {
        viewModelScope.launch { prefsRepo.setVoiceSettings(settings) }
    }

    fun resolveRecognitionLanguage(): String {
        val prefs = preferences.value
        return when (prefs.voiceSettings.language) {
            VoiceLanguagePreference.SW_TZ -> "sw-TZ"
            VoiceLanguagePreference.EN_US -> "en-US"
            VoiceLanguagePreference.AUTO ->
                if (prefs.language == LanguagePreference.SW) "sw-TZ" else "en-US"
        }
    }

    fun speakMessage(messageId: String, text: String) {
        if (ttsHelper.speakingMessageId.value == messageId) {
            ttsHelper.stop()
            return
        }
        val prefs = preferences.value
        val note = ttsHelper.speak(messageId, text, prefs.voiceSettings.language, prefs.language)
        if (note != null) _voiceNotice.value = note
    }

    fun testVoice() {
        val prefs = preferences.value
        val useSw = prefs.voiceSettings.language == VoiceLanguagePreference.SW_TZ ||
            (prefs.voiceSettings.language == VoiceLanguagePreference.AUTO && prefs.language == LanguagePreference.SW)
        val sample = if (useSw) {
            "Habari! Mimi ni ELVIS AI. Sauti ya Kiswahili iko tayari kwenye simu yako."
        } else {
            "Hello! I am ELVIS AI. Voice responses are ready on your Android phone."
        }
        val note = ttsHelper.speak("voice_test", sample, prefs.voiceSettings.language, prefs.language)
        _voiceNotice.value = note ?: "Playing voice test..."
    }

    fun saveBackendBaseUrl(rawUrl: String): Boolean {
        val validated = apiClient.validateHttpsBaseUrl(rawUrl) ?: return false
        viewModelScope.launch {
            prefsRepo.setBackendBaseUrl(validated)
            _uiNotice.value = "Server URL updated."
            refreshServerState()
        }
        return true
    }

    fun resetBackendBaseUrl() {
        viewModelScope.launch {
            prefsRepo.setBackendBaseUrl(BuildConfig.DEFAULT_API_BASE_URL)
            _uiNotice.value = "Server URL reset to default."
            refreshServerState()
        }
    }

    fun saveSessionToken(token: String) {
        tokenStore.saveBearerToken(token)
        _hasSessionToken.value = tokenStore.hasBearerToken()
        _uiNotice.value = if (_hasSessionToken.value) {
            "Session token stored securely in Android Keystore."
        } else {
            "Session token cleared."
        }
        refreshCreditsIfSignedIn()
    }

    fun clearSessionToken() {
        tokenStore.clearBearerToken()
        _hasSessionToken.value = false
        _creditSummary.value = null
        _uiNotice.value = "Signed out of this device."
    }

    fun clearVoiceNotice() {
        _voiceNotice.value = null
        speechHelper.clearError()
    }

    fun clearUiNotice() {
        _uiNotice.value = null
    }

    fun clearImageError() {
        _imageError.value = null
    }

    override fun onCleared() {
        speechHelper.destroy()
        ttsHelper.shutdown()
        super.onCleared()
    }
}
