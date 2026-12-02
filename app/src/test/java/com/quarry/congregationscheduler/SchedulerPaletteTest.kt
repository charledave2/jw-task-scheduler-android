package com.quarry.congregationscheduler

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertTrue
import org.junit.Test

class SchedulerPaletteTest {
    @Test
    fun textOnAccentColorsMeetsContrastInEveryPaletteAndMode() {
        SchedulerPaletteOptions.forEach { palette ->
            listOf(false, true).forEach { dark ->
                val colors = schedulerColorScheme(dark, palette.id)
                val pairs = mapOf(
                    "primary" to (colors.onPrimary to colors.primary),
                    "secondary" to (colors.onSecondary to colors.secondary),
                    "tertiary" to (colors.onTertiary to colors.tertiary),
                    "primary container" to (colors.onPrimaryContainer to colors.primaryContainer),
                    "secondary container" to (colors.onSecondaryContainer to colors.secondaryContainer),
                    "surface" to (colors.onSurface to colors.surface),
                    "background" to (colors.onBackground to colors.background)
                )
                pairs.forEach { (role, pair) ->
                    val contrast = contrastRatio(pair.first, pair.second)
                    assertTrue("${palette.id} dark=$dark $role contrast was $contrast", contrast >= 4.5f)
                }
            }
        }
    }

    private fun contrastRatio(foreground: Color, background: Color): Float {
        val first = foreground.luminance()
        val second = background.luminance()
        return (maxOf(first, second) + .05f) / (minOf(first, second) + .05f)
    }
}
