package com.elvisai.chat.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.elvisai.chat.BuildConfig
import com.elvisai.chat.data.model.LanguagePreference
import com.elvisai.chat.data.model.ThemeMode
import com.elvisai.chat.data.model.VoiceLanguagePreference
import com.elvisai.chat.data.model.VoiceSettings
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.elvisDataStore by preferencesDataStore(name = "elvis_preferences")

data class AppPreferences(
    val themeMode: ThemeMode = ThemeMode.DARK,
    val language: LanguagePreference = LanguagePreference.AUTO,
    val voiceSettings: VoiceSettings = VoiceSettings(),
    val useSearch: Boolean = false,
    val backendBaseUrl: String = BuildConfig.DEFAULT_API_BASE_URL
)

class PreferencesRepository(private val context: Context) {

    private object Keys {
        val THEME = stringPreferencesKey("theme_mode")
        val LANGUAGE = stringPreferencesKey("language_pref")
        val VOICE_AUTO_SPEAK = booleanPreferencesKey("voice_auto_speak")
        val VOICE_LANGUAGE = stringPreferencesKey("voice_language")
        val USE_SEARCH = booleanPreferencesKey("use_search")
        val BACKEND_URL = stringPreferencesKey("backend_base_url")
    }

    val preferencesFlow: Flow<AppPreferences> = context.elvisDataStore.data.map { prefs ->
        val rawUrl = prefs[Keys.BACKEND_URL]?.trim().orEmpty()
        AppPreferences(
            themeMode = ThemeMode.fromKey(prefs[Keys.THEME]),
            language = LanguagePreference.fromKey(prefs[Keys.LANGUAGE]),
            voiceSettings = VoiceSettings(
                autoSpeak = prefs[Keys.VOICE_AUTO_SPEAK] ?: false,
                language = VoiceLanguagePreference.fromKey(prefs[Keys.VOICE_LANGUAGE])
            ),
            useSearch = prefs[Keys.USE_SEARCH] ?: false,
            backendBaseUrl = rawUrl.ifEmpty { BuildConfig.DEFAULT_API_BASE_URL }
        )
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        context.elvisDataStore.edit { it[Keys.THEME] = mode.key }
    }

    suspend fun setLanguage(language: LanguagePreference) {
        context.elvisDataStore.edit { it[Keys.LANGUAGE] = language.key }
    }

    suspend fun setVoiceSettings(settings: VoiceSettings) {
        context.elvisDataStore.edit {
            it[Keys.VOICE_AUTO_SPEAK] = settings.autoSpeak
            it[Keys.VOICE_LANGUAGE] = settings.language.key
        }
    }

    suspend fun setUseSearch(enabled: Boolean) {
        context.elvisDataStore.edit { it[Keys.USE_SEARCH] = enabled }
    }

    suspend fun setBackendBaseUrl(url: String) {
        context.elvisDataStore.edit { it[Keys.BACKEND_URL] = url.trim().trimEnd('/') }
    }
}
