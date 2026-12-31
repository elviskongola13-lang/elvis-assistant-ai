package com.elvisai.chat

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elvisai.chat.data.model.ThemeMode
import com.elvisai.chat.ui.navigation.ElvisNavHost
import com.elvisai.chat.ui.theme.ElvisAITheme
import com.elvisai.chat.viewmodel.ElvisViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        setContent {
            val viewModel: ElvisViewModel = viewModel()
            val prefs by viewModel.preferences.collectAsStateWithLifecycle()
            ElvisAITheme(darkTheme = prefs.themeMode == ThemeMode.DARK) {
                ElvisNavHost(viewModel = viewModel)
            }
        }
    }
}
