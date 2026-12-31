package com.elvisai.chat.ui.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ChatBubbleOutline
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.elvisai.chat.ui.components.ElvisLogo
import com.elvisai.chat.ui.screens.AboutScreen
import com.elvisai.chat.ui.screens.ChatScreen
import com.elvisai.chat.ui.screens.HistoryScreen
import com.elvisai.chat.ui.screens.HomeScreen
import com.elvisai.chat.ui.screens.ImagesScreen
import com.elvisai.chat.ui.screens.SettingsScreen
import com.elvisai.chat.ui.theme.ElvisIndigoLight
import com.elvisai.chat.viewmodel.ElvisViewModel

private sealed class TabRoute(val route: String, val label: String, val icon: ImageVector) {
    data object Home : TabRoute("home", "Home", Icons.Rounded.Home)
    data object Chat : TabRoute("chat", "Chat", Icons.Rounded.ChatBubbleOutline)
    data object Images : TabRoute("images", "Images", Icons.Rounded.Image)
    data object History : TabRoute("history", "History", Icons.Rounded.History)
    data object Settings : TabRoute("settings", "Settings", Icons.Rounded.Settings)
}

private val BOTTOM_TABS = listOf(
    TabRoute.Home,
    TabRoute.Chat,
    TabRoute.Images,
    TabRoute.History,
    TabRoute.Settings
)

@Composable
fun ElvisNavHost(viewModel: ElvisViewModel) {
    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route

    val prefs by viewModel.preferences.collectAsStateWithLifecycle()
    val apiStatus by viewModel.apiStatus.collectAsStateWithLifecycle()
    val statusLoading by viewModel.statusLoading.collectAsStateWithLifecycle()
    val conversations by viewModel.conversations.collectAsStateWithLifecycle()
    val messages by viewModel.activeMessages.collectAsStateWithLifecycle()
    val isChatGenerating by viewModel.isChatGenerating.collectAsStateWithLifecycle()
    val savedImages by viewModel.savedImages.collectAsStateWithLifecycle()
    val isImageGenerating by viewModel.isImageGenerating.collectAsStateWithLifecycle()
    val imageError by viewModel.imageError.collectAsStateWithLifecycle()
    val imageCooldown by viewModel.imageCooldownSeconds.collectAsStateWithLifecycle()
    val credits by viewModel.creditSummary.collectAsStateWithLifecycle()
    val hasToken by viewModel.hasSessionToken.collectAsStateWithLifecycle()
    val countdown by viewModel.resetCountdown.collectAsStateWithLifecycle()
    val pendingPrompt by viewModel.pendingChatPrompt.collectAsStateWithLifecycle()
    val uiNotice by viewModel.uiNotice.collectAsStateWithLifecycle()
    val voiceNotice by viewModel.voiceNotice.collectAsStateWithLifecycle()

    val isListening by viewModel.speechHelper.isListening.collectAsStateWithLifecycle()
    val partialText by viewModel.speechHelper.partialText.collectAsStateWithLifecycle()
    val speechError by viewModel.speechHelper.errorMessage.collectAsStateWithLifecycle()
    val speakingId by viewModel.ttsHelper.speakingMessageId.collectAsStateWithLifecycle()
    val swAvailable by viewModel.ttsHelper.swahiliAvailable.collectAsStateWithLifecycle()
    val enAvailable by viewModel.ttsHelper.englishAvailable.collectAsStateWithLifecycle()

    LaunchedEffect(uiNotice) {
        if (!uiNotice.isNullOrBlank()) {
            snackbarHostState.showSnackbar(uiNotice!!)
            viewModel.clearUiNotice()
        }
    }

    fun navigateToTab(route: String) {
        navController.navigate(route) {
            popUpTo(navController.graph.findStartDestination().id) { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            if (currentRoute != "about") {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    ElvisLogo(boxSize = 30.dp)
                    Spacer(Modifier.width(8.dp))
                }
            }
        },
        bottomBar = {
            if (currentRoute != "about") {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceVariant) {
                    BOTTOM_TABS.forEach { tab ->
                        val selected = currentRoute == tab.route
                        NavigationBarItem(
                            selected = selected,
                            onClick = { navigateToTab(tab.route) },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label, style = MaterialTheme.typography.labelSmall) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = ElvisIndigoLight,
                                selectedTextColor = ElvisIndigoLight
                            )
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            NavHost(navController = navController, startDestination = TabRoute.Home.route) {
                composable(TabRoute.Home.route) {
                    HomeScreen(
                        apiStatus = apiStatus,
                        onStartChat = { prompt ->
                            if (!prompt.isNullOrBlank()) {
                                viewModel.startNewChat()
                                viewModel.queueChatPrompt(prompt)
                            }
                            navigateToTab(TabRoute.Chat.route)
                        },
                        onOpenImages = { navigateToTab(TabRoute.Images.route) },
                        onOpenSettings = { navigateToTab(TabRoute.Settings.route) }
                    )
                }

                composable(TabRoute.Chat.route) {
                    ChatScreen(
                        messages = messages,
                        isGenerating = isChatGenerating,
                        language = prefs.language,
                        useSearch = prefs.useSearch,
                        isListening = isListening,
                        partialTranscript = partialText,
                        speechError = speechError,
                        voiceNotice = voiceNotice,
                        speakingMessageId = speakingId,
                        recognitionLangTag = viewModel.resolveRecognitionLanguage(),
                        pendingPrompt = pendingPrompt,
                        onConsumePendingPrompt = viewModel::consumePendingPrompt,
                        onLanguageChange = viewModel::setLanguage,
                        onToggleSearch = viewModel::setUseSearch,
                        onSendMessage = viewModel::sendChatMessage,
                        onStopGenerating = viewModel::stopChatGeneration,
                        onNewChat = viewModel::startNewChat,
                        onClearChat = viewModel::clearActiveConversation,
                        onStartListening = { lang, cb -> viewModel.speechHelper.startListening(lang, cb) },
                        onStopListening = { viewModel.speechHelper.stop() },
                        onSpeakMessage = viewModel::speakMessage,
                        onDismissVoiceNotice = viewModel::clearVoiceNotice
                    )
                }

                composable(TabRoute.Images.route) {
                    ImagesScreen(
                        images = savedImages,
                        isGenerating = isImageGenerating,
                        errorMessage = imageError,
                        cooldownSeconds = imageCooldown,
                        creditSummary = credits,
                        resetCountdown = countdown,
                        hasSessionToken = hasToken,
                        onGenerate = viewModel::generateImage,
                        onSaveToGallery = viewModel::saveImageToGallery,
                        onDelete = viewModel::deleteImage,
                        onOpenSettings = { navigateToTab(TabRoute.Settings.route) },
                        onDismissError = viewModel::clearImageError
                    )
                }

                composable(TabRoute.History.route) {
                    HistoryScreen(
                        conversations = conversations,
                        onOpenConversation = { id ->
                            viewModel.openConversation(id)
                            navigateToTab(TabRoute.Chat.route)
                        },
                        onDeleteConversation = viewModel::deleteConversation
                    )
                }

                composable(TabRoute.Settings.route) {
                    SettingsScreen(
                        preferences = prefs,
                        apiStatus = apiStatus,
                        statusLoading = statusLoading,
                        conversationCount = conversations.size,
                        imageCount = savedImages.size,
                        speechAvailable = viewModel.speechHelper.isAvailable(),
                        swahiliVoiceAvailable = swAvailable,
                        englishVoiceAvailable = enAvailable,
                        hasSessionToken = hasToken,
                        onThemeChange = viewModel::setThemeMode,
                        onLanguageChange = viewModel::setLanguage,
                        onVoiceSettingsChange = viewModel::setVoiceSettings,
                        onTestVoice = viewModel::testVoice,
                        onSaveServerUrl = viewModel::saveBackendBaseUrl,
                        onResetServerUrl = viewModel::resetBackendBaseUrl,
                        onSaveSessionToken = viewModel::saveSessionToken,
                        onClearSessionToken = viewModel::clearSessionToken,
                        onRefreshStatus = viewModel::refreshServerState,
                        onClearHistory = viewModel::clearAllHistory,
                        onClearImages = viewModel::clearAllImages,
                        onOpenAbout = { navController.navigate("about") }
                    )
                }

                composable("about") {
                    AboutScreen(onBack = { navController.popBackStack() })
                }
            }
        }
    }
}
