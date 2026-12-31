package com.elvisai.chat.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elvisai.chat.ui.theme.ElvisIndigoLight

private sealed class ContentBlock {
    data class TextBlock(val text: String) : ContentBlock()
    data class CodeBlock(val language: String, val code: String) : ContentBlock()
}

/**
 * Lightweight, XSS-safe Compose renderer for Markdown text and fenced code blocks
 * (no WebView overhead — keeps memory usage low on Samsung Galaxy A06).
 */
@Composable
fun MessageContent(
    markdown: String,
    modifier: Modifier = Modifier
) {
    val blocks = splitMarkdownBlocks(markdown)
    val clipboard = LocalClipboardManager.current

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        blocks.forEach { block ->
            when (block) {
                is ContentBlock.TextBlock -> {
                    Text(
                        text = formatInlineMarkdown(block.text),
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                is ContentBlock.CodeBlock -> {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(
                                MaterialTheme.colorScheme.background,
                                RoundedCornerShape(12.dp)
                            )
                            .border(
                                1.dp,
                                MaterialTheme.colorScheme.outline,
                                RoundedCornerShape(12.dp)
                            )
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 4.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = block.language.ifBlank { "code" },
                                style = MaterialTheme.typography.labelSmall,
                                color = ElvisIndigoLight
                            )
                            IconButton(
                                onClick = { clipboard.setText(AnnotatedString(block.code)) },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.ContentCopy,
                                    contentDescription = "Copy code",
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                        Text(
                            text = block.code,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 13.sp,
                            lineHeight = 19.sp,
                            color = MaterialTheme.colorScheme.onBackground,
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState())
                                .padding(start = 12.dp, end = 12.dp, bottom = 12.dp)
                        )
                    }
                }
            }
        }
    }
}

private fun splitMarkdownBlocks(raw: String): List<ContentBlock> {
    val regex = Regex("```([a-zA-Z0-9_+-]*)\\n?([\\s\\S]*?)```")
    val result = mutableListOf<ContentBlock>()
    var cursor = 0
    for (match in regex.findAll(raw)) {
        if (match.range.first > cursor) {
            val before = raw.substring(cursor, match.range.first).trim()
            if (before.isNotEmpty()) result.add(ContentBlock.TextBlock(before))
        }
        val lang = match.groupValues[1].trim()
        val code = match.groupValues[2].trimEnd()
        result.add(ContentBlock.CodeBlock(lang, code))
        cursor = match.range.last + 1
    }
    if (cursor < raw.length) {
        val tail = raw.substring(cursor).trim()
        if (tail.isNotEmpty()) result.add(ContentBlock.TextBlock(tail))
    }
    return if (result.isEmpty()) listOf(ContentBlock.TextBlock(raw)) else result
}

private fun formatInlineMarkdown(raw: String): AnnotatedString {
    val boldRegex = Regex("\\*\\*(.+?)\\*\\*|`([^`]+)`")
    val cleaned = raw
        .replace(Regex("(?m)^\\s{0,3}#{1,6}\\s+"), "")
        .replace(Regex("(?m)^\\s*[-*]\\s+"), "• ")
    return buildAnnotatedString {
        var cursor = 0
        for (match in boldRegex.findAll(cleaned)) {
            if (match.range.first > cursor) {
                append(cleaned.substring(cursor, match.range.first))
            }
            val boldPart = match.groupValues[1]
            val codePart = match.groupValues[2]
            if (boldPart.isNotEmpty()) {
                withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) {
                    append(boldPart)
                }
            } else if (codePart.isNotEmpty()) {
                withStyle(SpanStyle(fontFamily = FontFamily.Monospace, color = ElvisIndigoLight)) {
                    append(codePart)
                }
            }
            cursor = match.range.last + 1
        }
        if (cursor < cleaned.length) {
            append(cleaned.substring(cursor))
        }
    }
}
