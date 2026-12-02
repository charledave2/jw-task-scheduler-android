package com.quarry.congregationscheduler

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.twotone.Fingerprint
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.withFrameNanos
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.SecureFlagPolicy
import androidx.core.view.WindowCompat

@Composable
internal fun AppSecurityShell(activity: MainActivity, lock: AppLockController) {
    val lifecycleOwner = activity
    val scope = rememberCoroutineScope()
    DisposableEffect(lock, lifecycleOwner) {
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) scope.launch {
                // Let the opaque lock window attach before showing the legacy fingerprint dialog.
                withFrameNanos { }
                withFrameNanos { }
                lock.onForeground()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    val preferences = activity.getSharedPreferences("scheduler_preferences", android.content.Context.MODE_PRIVATE)
    fun readThemeMode() = preferences.getString("theme_mode", null)
        ?: if (preferences.getBoolean("dark_appearance", false)) "dark" else "light"
    fun readPalette() = preferences.getString("color_palette", "forest") ?: "forest"

    var themeMode by remember(preferences) { mutableStateOf(readThemeMode()) }
    var palette by remember(preferences) { mutableStateOf(readPalette()) }
    DisposableEffect(preferences) {
        val listener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
            when (key) {
                "theme_mode", "dark_appearance" -> themeMode = readThemeMode()
                "color_palette" -> palette = readPalette()
            }
        }
        preferences.registerOnSharedPreferenceChangeListener(listener)
        onDispose { preferences.unregisterOnSharedPreferenceChangeListener(listener) }
    }
    val systemDark = androidx.compose.foundation.isSystemInDarkTheme()
    val dark = themeMode == "dark" || (themeMode == "system" && systemDark)
    val windowColor = remember(dark, palette) { schedulerColorScheme(dark, palette).background.toArgb() }
    SideEffect {
        val window = activity.window
        @Suppress("DEPRECATION")
        window.statusBarColor = windowColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = windowColor
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }
    Box(Modifier.fillMaxSize()) {
        // Retain photo pickers, navigation and local editing state behind the opaque lock window.
        // On a locked cold launch no app data is initialized until authentication succeeds.
        if (lock.hasOpenedSession) {
            Box(Modifier.fillMaxSize().graphicsLayer(alpha=if(lock.locked)0f else 1f).then(if(lock.locked)Modifier.clearAndSetSemantics{} else Modifier)) {
                SchedulerApp(lock)
            }
        }
        if(lock.locked) SchedulerTheme(dark=dark, palette=palette) {
            Dialog(onDismissRequest=lock::closeApp,properties=DialogProperties(usePlatformDefaultWidth=false,dismissOnClickOutside=false,securePolicy=SecureFlagPolicy.SecureOn,decorFitsSystemWindows=false)) {
                Surface(Modifier.fillMaxSize(),color=MaterialTheme.colorScheme.background) {
                    Column(Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(28.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center) {
                        SchedulerBrandMark(88.dp)
                        Spacer(Modifier.height(24.dp))
                        Text("App locked",style = MaterialTheme.typography.headlineSmall)
                        Text("Unlock to view your workspace.",style = MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=8.dp,bottom=20.dp))
                        lock.message?.let { Text(it,style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(bottom=16.dp)) }
                        Button(onClick=lock::unlock,enabled=!lock.busy,modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
                            if (lock.busy) SchedulerProgressIndicator(size = 18.dp, label = "Authenticating")
                            else Icon(Icons.TwoTone.Fingerprint, null, Modifier.size(20.dp))
                            Spacer(Modifier.width(SchedulerSpacing.small))
                            Text(if (lock.busy) "Authenticating…" else "Unlock")
                        }
                        TextButton(onClick=lock::openSecuritySettings,enabled=!lock.busy,modifier=Modifier.padding(top=8.dp)) {
                            Text("Phone security settings")
                        }
                    }
                }
            }
        }
    }
}
