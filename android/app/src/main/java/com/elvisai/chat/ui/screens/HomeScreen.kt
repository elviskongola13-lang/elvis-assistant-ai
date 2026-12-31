package com.elvisai.chat.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.AutoStories
import androidx.compose.material.icons.rounded.ChatBubbleOutline
import androidx.compose.material.icons.rounded.Code
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Translate
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elvisai.chat.data.model.ApiStatusDto
import com.elvisai.chat.ui.components.ElvisLogo
import com.elvisai.chat.ui.theme.ElvisAmber
import com.elvisai.chat.ui.theme.ElvisBlue
import com.elvisai.chat.ui.theme.ElvisHeroBg
import com.elvisai.chat.ui.theme.ElvisIndigo
import com.elvisai.chat.ui.theme.ElvisIndigoLight
import com.elvisai.chat.ui.theme.ElvisViolet

private data class CapabilityCard(
    val title: String,
    val description: String,
    val prompt: String,
    val icon: ImageVector
)

private val CAPABILITIES = listOf(
    CapabilityCard(
        title = "English & Kiswahili",
        description = "Translate naturally, write messages, or switch languages mid-chat.",
        prompt = "Tafsiri sentensi hii kwa Kiingereza na uieleze kwa urahisi: \"Elimu ni ufunguo wa maisha.\"",
        icon = Icons.Rounded.Translate
    ),
    CapabilityCard(
        title = "School Subjects & Math",
        description = "Step-by-step explanations for algebra, physics, biology, and exams.",
        prompt = "Solve 3x² - 12x + 9 = 0 step by step and explain how to check the roots.",
        icon = Icons.Rounded.AutoStories
    ),
    CapabilityCard(
        title = "Stories, Articles & Messages",
        description = "Draft essays, speeches, creative stories, or professional emails.",
        prompt = "Write a short inspiring story about a young student in Dar es Salaam building a solar invention.",
        icon = Icons.Rounded.EditNote
    ),
    CapabilityCard(
        title = "Programming & Coding",
        description = "Write, review, and debug Python, Kotlin, JavaScript, HTML, and SQL.",
        prompt = "Write a clean Python function that checks whether a word is a palindrome and explain each line.",
        icon = Icons.Rounded.Code
    )
)

@Composable
fun HomeScreen(
    apiStatus: ApiStatusDto?,
    onStartChat: (String?) -> Unit,
    onOpenImages: () -> Unit,
    onOpenSettings: () -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item(key = "hero") {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(
                                ElvisHeroBg,
                                Color(0xFF131938),
                                Color(0xFF1A1542)
                            )
                        )
                    )
                    .border(
                        width = 1.dp,
                        color = Color.White.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(24.dp)
                    )
                    .padding(22.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                ElvisLogo(boxSize = 48.dp, showWordmark = false)

                val headline = buildAnnotatedString {
                    withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.Bold)) {
                        append("ELVIS ")
                    }
                    withStyle(
                        SpanStyle(
                            brush = Brush.horizontalGradient(listOf(ElvisViolet, ElvisIndigoLight, ElvisBlue)),
                            fontWeight = FontWeight.Bold
                        )
                    ) {
                        append("AI")
                    }
                }
                Text(text = headline, fontSize = 36.sp, letterSpacing = (-0.8).sp)

                Text(
                    text = "Your Intelligent AI Assistant",
                    style = MaterialTheme.typography.titleLarge,
                    color = Color(0xFFF1F5F9)
                )

                Text(
                    text = "Ask anything. Create anything. Fast answers in English and Kiswahili optimized for your Android phone.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = Color(0xFFCBD5E1)
                )

                Spacer(modifier = Modifier.height(4.dp))

                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = { onStartChat(null) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = ElvisIndigo)
                    ) {
                        Icon(Icons.Rounded.ChatBubbleOutline, null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Start Chatting", fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.width(8.dp))
                        Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, modifier = Modifier.size(18.dp))
                    }

                    OutlinedButton(
                        onClick = onOpenImages,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Icon(Icons.Rounded.Image, null, tint = Color.White, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Create an Image", color = Color.White, fontWeight = FontWeight.Medium)
                    }
                }

                if (apiStatus != null && !apiStatus.configured) {
                    Text(
                        text = "Backend server is not connected yet. Tap here to check Settings.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = ElvisAmber,
                        modifier = Modifier
                            .padding(top = 4.dp)
                            .clickable(onClick = onOpenSettings)
                    )
                }
            }
        }

        item(key = "section_heading") {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "Explore what you can do",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onBackground
                )
                Text(
                    text = "Tap any topic below to start a conversation immediately.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        items(CAPABILITIES, key = { it.title }) { card ->
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(18.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(18.dp))
                    .clickable { onStartChat(card.prompt) }
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(ElvisIndigo.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(card.icon, contentDescription = null, tint = ElvisIndigoLight)
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp)
                    )
                }
                Text(
                    text = card.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = card.description,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
