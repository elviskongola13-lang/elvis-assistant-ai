package com.elvisai.chat.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.elvisai.chat.data.local.AppPreferences
import com.elvisai.chat.data.model.ApiStatusDto
import com.elvisai.chat.data.model.LanguagePreference
import com.elvisai.chat.data.model.ThemeMode
import com.elvisai.chat.data.model.VoiceLanguagePreference
import com.elvisai.chat.data.model.VoiceSettings
import com.elvisai.chat.ui.theme.ElvisEmerald
import com.elvisai.chat.ui.theme.ElvisIndigo
import com.elvisai.chat.ui.theme.ElvisIndigoLight
import com.elvisai.chat.ui.theme.ElvisRose

@Composable
fun SettingsScreen(
    preferences: AppPreferences,
    apiStatus: ApiStatusDto?,
    statusLoading: Boolean,
    conversationCount: Int,
    imageCount: Int,
    speechAvailable: Boolean,
    swahiliVoiceAvailable: Boolean,
    englishVoiceAvailable: Boolean,
    hasSessionToken: Boolean,
    onThemeChange: (ThemeMode) -> Unit,
    onLanguageChange: (LanguagePreference) -> Unit,
    onVoiceSettingsChange: (VoiceSettings) -> Unit,
    onTestVoice: () -> Unit,
    onSaveServerUrl: (String) -> Boolean,
    onResetServerUrl: () -> Unit,
    onSaveSessionToken: (String) -> Unit,
    onClearSessionToken: () -> Unit,
    onRefreshStatus: () -> Unit,
    onClearHistory: () -> Unit,
    onClearImages: () -> Unit,
    onOpenAbout: () -> Unit
) {
    var serverUrlDraft by remember(preferences.backendBaseUrl) { mutableStateOf(preferences.backendBaseUrl) }
    var serverUrlError by remember { mutableStateOf<String?>(null) }
    var tokenDraft by remember { mutableStateOf("") }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item(key = "title") {
            Text(
                text = "Settings",
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.onBackground
            )
        }

        item(key = "appearance") {
            SettingsCard(title = "Appearance & Language") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ThemeMode.entries.forEach { mode ->
                        FilterChip(
                            selected = preferences.themeMode == mode,
                            onClick = { onThemeChange(mode) },
                            label = { Text(mode.label) }
                        )
                    }
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    LanguagePreference.entries.forEach { lang ->
                        FilterChip(
                            selected = preferences.language == lang,
                            onClick = { onLanguageChange(lang) },
                            label = { Text(lang.label) }
                        )
                    }
                }
            }
        }

        item(key = "voice") {
            SettingsCard(title = "Voice Assistant") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Auto Speak replies", style = MaterialTheme.typography.bodyLarge)
                        Text(
                            "Read new ELVIS AI responses aloud automatically.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = preferences.voiceSettings.autoSpeak,
                        onCheckedChange = {
                            onVoiceSettingsChange(preferences.voiceSettings.copy(autoSpeak = it))
                        }
                    )
                }

                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    VoiceLanguagePreference.entries.forEach { lang ->
                        FilterChip(
                            selected = preferences.voiceSettings.language == lang,
                            onClick = {
                                onVoiceSettingsChange(preferences.voiceSettings.copy(language = lang))
                            },
                            label = { Text(lang.label) }
                        )
                    }
                }

                Text(
                    text = "Mic speech service: ${if (speechAvailable) "Available" else "Not installed"} • " +
                        "Kiswahili TTS: ${if (swahiliVoiceAvailable) "Ready" else "Missing"} • " +
                        "English TTS: ${if (englishVoiceAvailable) "Ready" else "Missing"}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                OutlinedButton(
                    onClick = onTestVoice,
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Text("Test voice")
                }
            }
        }

        item(key = "server") {
            SettingsCard(title = "Backend Server (HTTPS Only)") {
                Text(
                    text = "Secret API keys (like GEMINI_API_KEY) remain strictly on your backend server — never inside this APK.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = when {
                        statusLoading -> "Checking server..."
                        apiStatus?.configured == true -> "Connected • ${apiStatus.textModelLabel}"
                        else -> apiStatus?.message ?: "Not checked yet"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = if (apiStatus?.configured == true) ElvisEmerald else ElvisIndigoLight
                )
                OutlinedTextField(
                    value = serverUrlDraft,
                    onValueChange = {
                        serverUrlDraft = it
                        serverUrlError = null
                    },
                    label = { Text("Server URL (https://)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )
                if (serverUrlError != null) {
                    Text(serverUrlError!!, style = MaterialTheme.typography.labelSmall, color = ElvisRose)
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Button(
                        onClick = {
                            if (!onSaveServerUrl(serverUrlDraft)) {
                                serverUrlError = "Enter a valid https:// server URL."
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = ElvisIndigo),
                        shape = RoundedCornerShape(12.dp)
                    ) { Text("Save URL") }
                    OutlinedButton(onClick = onResetServerUrl, shape = RoundedCornerShape(12.dp)) {
                        Text("Reset")
                    }
                    OutlinedButton(onClick = onRefreshStatus, shape = RoundedCornerShape(12.dp)) {
                        Icon(Icons.Rounded.Refresh, null)
                        Spacer(Modifier.width(4.dp))
                        Text("Check")
                    }
                }
            }
        }

        item(key = "account") {
            SettingsCard(title = "Account Session (For Daily Image Credits)") {
                Text(
                    text = if (hasSessionToken) "Encrypted session token is stored in Android Keystore."
                    else "Optional: paste your Firebase ID token to enforce 4/day image credits on the server.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedTextField(
                    value = tokenDraft,
                    onValueChange = { tokenDraft = it },
                    label = { Text("Bearer ID token") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            onSaveSessionToken(tokenDraft)
                            tokenDraft = ""
                        },
                        enabled = tokenDraft.isNotBlank(),
                        colors = ButtonDefaults.buttonColors(containerColor = ElvisIndigo),
                        shape = RoundedCornerShape(12.dp)
                    ) { Text("Save token") }
                    if (hasSessionToken) {
                        OutlinedButton(onClick = onClearSessionToken, shape = RoundedCornerShape(12.dp)) {
                            Text("Sign out", color = ElvisRose)
                        }
                    }
                }
            }
        }

        item(key = "storage") {
            SettingsCard(title = "Storage & Data") {
                Text(
                    text = "$conversationCount saved chats • $imageCount saved images",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = onClearHistory,
                        enabled = conversationCount > 0,
                        shape = RoundedCornerShape(12.dp)
                    ) { Text("Clear chats") }
                    OutlinedButton(
                        onClick = onClearImages,
                        enabled = imageCount > 0,
                        shape = RoundedCornerShape(12.dp)
                    ) { Text("Clear images") }
                }
            }
        }

        item(key = "about_link") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(16.dp))
                    .clickable(onClick = onOpenAbout)
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("About ELVIS AI", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Android 14+ native build • Samsung Galaxy A06 optimized",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null)
            }
        }
    }
}

@Composable
private fun SettingsCard(
    title: String,
    content: @Composable () -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(MaterialTheme.colorScheme.surface)
            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(18.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface
        )
        content()
    }
}
