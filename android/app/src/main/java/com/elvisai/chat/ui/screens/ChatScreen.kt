package com.elvisai.chat.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.elvisai.chat.data.model.ChatMessage
import com.elvisai.chat.data.model.LanguagePreference
import com.elvisai.chat.ui.components.ElvisLogo
import com.elvisai.chat.ui.components.MessageContent
import com.elvisai.chat.ui.theme.ElvisIndigo
import com.elvisai.chat.ui.theme.ElvisIndigoLight
import com.elvisai.chat.ui.theme.ElvisRose

@Composable
fun ChatScreen(
    messages: List<ChatMessage>,
    isGenerating: Boolean,
    language: LanguagePreference,
    useSearch: Boolean,
    isListening: Boolean,
    partialTranscript: String,
    speechError: String?,
    voiceNotice: String?,
    speakingMessageId: String?,
    recognitionLangTag: String,
    pendingPrompt: String?,
    onConsumePendingPrompt: () -> Unit,
    onLanguageChange: (LanguagePreference) -> Unit,
    onToggleSearch: (Boolean) -> Unit,
    onSendMessage: (String) -> Unit,
    onStopGenerating: () -> Unit,
    onNewChat: () -> Unit,
    onClearChat: () -> Unit,
    onStartListening: (String, (String) -> Unit) -> Unit,
    onStopListening: () -> Unit,
    onSpeakMessage: (String, String) -> Unit,
    onDismissVoiceNotice: () -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val listState = rememberLazyListState()
    var inputText by remember { mutableStateOf("") }
    var micPermissionError by remember { mutableStateOf<String?>(null) }

    val startMicAfterCheck = {
        micPermissionError = null
        onDismissVoiceNotice()
        val base = inputText.trimEnd()
        onStartListening(recognitionLangTag) { spoken ->
            inputText = if (base.isEmpty()) spoken else "$base $spoken"
        }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            startMicAfterCheck()
        } else {
            micPermissionError =
                "Microphone permission was denied. Enable it in Android Settings > Apps > ELVIS AI > Permissions to use voice input."
        }
    }

    LaunchedEffect(pendingPrompt) {
        if (!pendingPrompt.isNullOrBlank()) {
            onConsumePendingPrompt()
            onSendMessage(pendingPrompt)
        }
    }

    LaunchedEffect(messages.size, isGenerating) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        // Compact header toolbar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surfaceVariant)
                .border(0.5.dp, MaterialTheme.colorScheme.outline)
                .padding(horizontal = 12.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                LanguagePreference.entries.forEach { lang ->
                    FilterChip(
                        selected = language == lang,
                        onClick = { onLanguageChange(lang) },
                        label = { Text(lang.label, style = MaterialTheme.typography.labelSmall) }
                    )
                }
            }
            Row {
                IconButton(onClick = { onToggleSearch(!useSearch) }) {
                    Icon(
                        imageVector = Icons.Rounded.Public,
                        contentDescription = "Toggle web search",
                        tint = if (useSearch) ElvisIndigoLight else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                IconButton(onClick = onNewChat) {
                    Icon(Icons.Rounded.Add, contentDescription = "New chat")
                }
                if (messages.isNotEmpty()) {
                    IconButton(onClick = onClearChat) {
                        Icon(Icons.Rounded.DeleteOutline, contentDescription = "Clear conversation")
                    }
                }
            }
        }

        // Messages list
        if (messages.isEmpty()) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                ElvisLogo(boxSize = 52.dp, showWordmark = false)
                Spacer(Modifier.height(14.dp))
                Text(
                    text = "Ask ELVIS AI anything",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Type or tap the microphone to speak in English or Kiswahili.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(14.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(messages, key = { it.id }) { msg ->
                    val isUser = msg.role == "user"
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start
                    ) {
                        Surface(
                            color = when {
                                isUser -> ElvisIndigo
                                msg.isError -> ElvisRose.copy(alpha = 0.14f)
                                else -> MaterialTheme.colorScheme.surface
                            },
                            shape = RoundedCornerShape(
                                topStart = 18.dp,
                                topEnd = 18.dp,
                                bottomStart = if (isUser) 18.dp else 4.dp,
                                bottomEnd = if (isUser) 4.dp else 18.dp
                            ),
                            modifier = Modifier
                                .fillMaxWidth(if (isUser) 0.85f else 0.96f)
                                .border(
                                    width = if (isUser) 0.dp else 1.dp,
                                    color = if (msg.isError) ElvisRose.copy(alpha = 0.5f) else MaterialTheme.colorScheme.outline,
                                    shape = RoundedCornerShape(
                                        topStart = 18.dp,
                                        topEnd = 18.dp,
                                        bottomStart = if (isUser) 18.dp else 4.dp,
                                        bottomEnd = if (isUser) 4.dp else 18.dp
                                    )
                                )
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                if (isUser) {
                                    Text(
                                        text = msg.content,
                                        style = MaterialTheme.typography.bodyLarge,
                                        color = Color.White
                                    )
                                } else {
                                    MessageContent(markdown = msg.content)
                                    if (msg.sources.isNotEmpty()) {
                                        Spacer(Modifier.height(8.dp))
                                        Text(
                                            text = "Sources: " + msg.sources.joinToString(" • ") { it.title.ifBlank { it.url } },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = ElvisIndigoLight
                                        )
                                    }
                                    Row(
                                        modifier = Modifier.padding(top = 6.dp),
                                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        val isSpeakingThis = speakingMessageId == msg.id
                                        TextButton(
                                            onClick = { onSpeakMessage(msg.id, msg.content) },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Icon(
                                                imageVector = if (isSpeakingThis) Icons.Rounded.Stop else Icons.AutoMirrored.Rounded.VolumeUp,
                                                contentDescription = null,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(Modifier.width(4.dp))
                                            Text(
                                                text = if (isSpeakingThis) "Stop" else "Listen",
                                                style = MaterialTheme.typography.labelSmall
                                            )
                                        }
                                        TextButton(
                                            onClick = { clipboard.setText(AnnotatedString(msg.content)) },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.ContentCopy,
                                                contentDescription = null,
                                                modifier = Modifier.size(15.dp)
                                            )
                                            Spacer(Modifier.width(4.dp))
                                            Text("Copy", style = MaterialTheme.typography.labelSmall)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (isGenerating) {
                    item(key = "typing_indicator") {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp)
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = ElvisIndigoLight
                            )
                            Text(
                                text = "ELVIS AI is thinking...",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }

        // Listening / voice notice banners
        val activeNotice = micPermissionError ?: speechError ?: voiceNotice
        if (isListening) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(ElvisIndigo.copy(alpha = 0.16f))
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (partialTranscript.isNotBlank()) "Listening ($recognitionLangTag): $partialTranscript"
                    else "Listening in $recognitionLangTag... speak now",
                    style = MaterialTheme.typography.bodyMedium,
                    color = ElvisIndigoLight,
                    modifier = Modifier.weight(1f)
                )
                TextButton(onClick = onStopListening) { Text("Stop") }
            }
        } else if (!activeNotice.isNullOrBlank()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(ElvisRose.copy(alpha = 0.14f))
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = activeNotice,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    modifier = Modifier.weight(1f)
                )
                TextButton(
                    onClick = {
                        micPermissionError = null
                        onDismissVoiceNotice()
                    }
                ) { Text("Dismiss") }
            }
        }

        // Composer bar with Mic + Send/Stop
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surfaceVariant)
                .border(0.5.dp, MaterialTheme.colorScheme.outline)
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = inputText,
                onValueChange = { inputText = it },
                placeholder = { Text("Message ELVIS AI...") },
                modifier = Modifier.weight(1f),
                maxLines = 4,
                shape = RoundedCornerShape(18.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ElvisIndigo,
                    unfocusedBorderColor = MaterialTheme.colorScheme.outline
                )
            )

            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(if (isListening) ElvisRose else MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, CircleShape),
                contentAlignment = Alignment.Center
            ) {
                IconButton(
                    onClick = {
                        if (isListening) {
                            onStopListening()
                        } else {
                            val granted = ContextCompat.checkSelfPermission(
                                context,
                                Manifest.permission.RECORD_AUDIO
                            ) == PackageManager.PERMISSION_GRANTED
                            if (granted) startMicAfterCheck()
                            else micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                ) {
                    Icon(
                        imageVector = if (isListening) Icons.Rounded.MicOff else Icons.Rounded.Mic,
                        contentDescription = if (isListening) "Stop listening" else "Start voice input",
                        tint = if (isListening) Color.White else ElvisIndigoLight
                    )
                }
            }

            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(if (isGenerating) ElvisRose else ElvisIndigo),
                contentAlignment = Alignment.Center
            ) {
                IconButton(
                    onClick = {
                        if (isGenerating) {
                            onStopGenerating()
                        } else if (inputText.isNotBlank()) {
                            val toSend = inputText
                            inputText = ""
                            onSendMessage(toSend)
                        }
                    },
                    enabled = isGenerating || inputText.isNotBlank()
                ) {
                    Icon(
                        imageVector = if (isGenerating) Icons.Rounded.Stop else Icons.AutoMirrored.Rounded.Send,
                        contentDescription = if (isGenerating) "Stop" else "Send message",
                        tint = Color.White
                    )
                }
            }
        }
    }
}
