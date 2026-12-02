package com.quarry.congregationscheduler

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PaletteExportTest {
    @Test fun savedPalettesLeaveTheExportImageUnchanged() = runBlocking(Dispatchers.Main) {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val preferences = context.getSharedPreferences("scheduler_preferences", Context.MODE_PRIVATE)
        val previousPalette = preferences.getString("color_palette", null)
        val meeting = Meeting(
            date = "2026-12-03",
            type = "thursday",
            time = "18:00",
            slots = listOf(Slot("main_mic_1", "Microphone", "sample", "Sample Person", "mic")),
            rawMic = null
        )
        val departments = listOf("mic" to "Microphone")

        try {
            val store = AppStore(context)
            store.setColorPalette("forest")
            val reference = store.schedulePoster("Palette fixture", listOf(meeting), "Dec 3, 2026", departments)
            for (palette in listOf("terracotta", "graphite")) {
                store.setColorPalette(palette)
                // A fresh store reads the saved setting and renders without the first store's bitmap cache.
                val reopened = AppStore(context)
                assertEquals(palette, reopened.colorPalette.value)
                val poster = reopened.schedulePoster("Palette fixture", listOf(meeting), "Dec 3, 2026", departments)
                assertTrue("$palette changed the fixed print colors", reference.sameAs(poster))
            }
        } finally {
            preferences.edit().putString("color_palette", previousPalette).apply()
        }
    }
}
