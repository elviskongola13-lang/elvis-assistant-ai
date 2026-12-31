package com.elvisai.chat.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elvisai.chat.ui.theme.ElvisBlue
import com.elvisai.chat.ui.theme.ElvisIndigo
import com.elvisai.chat.ui.theme.ElvisViolet

@Composable
fun ElvisLogo(
    modifier: Modifier = Modifier,
    boxSize: Dp = 36.dp,
    fontSize: TextUnit = 18.sp,
    showWordmark: Boolean = true
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(
            modifier = Modifier
                .size(boxSize)
                .clip(RoundedCornerShape(boxSize * 0.28f))
                .background(
                    Brush.linearGradient(
                        colors = listOf(ElvisViolet, ElvisIndigo, ElvisBlue)
                    )
                )
                .border(
                    width = 1.dp,
                    color = Color.White.copy(alpha = 0.22f),
                    shape = RoundedCornerShape(boxSize * 0.28f)
                ),
            contentAlignment = Alignment.Center
        ) {
            Canvas(modifier = Modifier.size(boxSize * 0.62f)) {
                val sx = size.width / 32f
                val sy = size.height / 32f
                val prismPath = Path().apply {
                    moveTo(8.5f * sx, 7.5f * sy)
                    lineTo(23.5f * sx, 7.5f * sy)
                    lineTo(20.5f * sx, 11.75f * sy)
                    lineTo(12.75f * sx, 11.75f * sy)
                    lineTo(12.75f * sx, 14.25f * sy)
                    lineTo(19.5f * sx, 14.25f * sy)
                    lineTo(17.25f * sx, 17.75f * sy)
                    lineTo(12.75f * sx, 17.75f * sy)
                    lineTo(12.75f * sx, 20.25f * sy)
                    lineTo(23.5f * sx, 20.25f * sy)
                    lineTo(20.5f * sx, 24.5f * sy)
                    lineTo(8.5f * sx, 24.5f * sy)
                    close()
                }
                drawPath(path = prismPath, color = Color.White)
                drawCircle(
                    color = Color.White.copy(alpha = 0.92f),
                    radius = 2f * sx,
                    center = Offset(23f * sx, 16f * sy)
                )
            }
        }

        if (showWordmark) {
            val brandText = buildAnnotatedString {
                withStyle(SpanStyle(color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.Bold)) {
                    append("ELVIS ")
                }
                withStyle(
                    SpanStyle(
                        brush = Brush.horizontalGradient(listOf(ElvisViolet, ElvisIndigo, ElvisBlue)),
                        fontWeight = FontWeight.Bold
                    )
                ) {
                    append("AI")
                }
            }
            Text(
                text = brandText,
                fontSize = fontSize,
                letterSpacing = (-0.4).sp
            )
        }
    }
}
