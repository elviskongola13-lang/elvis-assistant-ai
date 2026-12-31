package com.elvisai.chat.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColors = darkColorScheme(
    primary = ElvisIndigo,
    onPrimary = Color.White,
    primaryContainer = ElvisSurfaceElevatedDark,
    onPrimaryContainer = ElvisIndigoLight,
    secondary = ElvisViolet,
    onSecondary = Color.White,
    tertiary = ElvisBlue,
    background = ElvisBgDark,
    onBackground = ElvisTextPrimaryDark,
    surface = ElvisSurfaceDark,
    onSurface = ElvisTextPrimaryDark,
    surfaceVariant = ElvisNavDark,
    onSurfaceVariant = ElvisTextSecondaryDark,
    outline = ElvisBorderDark,
    error = ElvisRose,
    onError = Color.White
)

private val LightColors = lightColorScheme(
    primary = ElvisIndigo,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE0E7FF),
    onPrimaryContainer = Color(0xFF3730A3),
    secondary = ElvisViolet,
    onSecondary = Color.White,
    tertiary = ElvisBlue,
    background = ElvisBgLight,
    onBackground = ElvisTextPrimaryLight,
    surface = ElvisSurfaceLight,
    onSurface = ElvisTextPrimaryLight,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = ElvisTextSecondaryLight,
    outline = ElvisBorderLight,
    error = ElvisRose,
    onError = Color.White
)

@Composable
fun ElvisAITheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        typography = ElvisTypography,
        content = content
    )
}
