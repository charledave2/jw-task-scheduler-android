package com.quarry.congregationscheduler

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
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
                    "tertiary container" to (colors.onTertiaryContainer to colors.tertiaryContainer),
                    "secondary text on raised surface" to (colors.onSurfaceVariant to colors.surfaceContainerHighest),
                    "primary actions on surface" to (colors.primary to colors.surface),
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

    @Test
    fun newPalettesUseTheirOwnLightAndDarkColors() {
        val newPalettes = mapOf("terracotta" to Color(0xFFF2DED0), "graphite" to Color(0xFFE5E8EC))
        newPalettes.forEach { (id, lightContainer) ->
            val option = SchedulerPaletteOptions.single { it.id == id }
            val light = schedulerColorScheme(dark = false, palette = id)
            val dark = schedulerColorScheme(dark = true, palette = id)
            assertEquals(option.swatch, light.primary)
            assertEquals(lightContainer, light.primaryContainer)
            assertNotEquals(light.primary, dark.primary)
            assertNotEquals(schedulerColorScheme(dark = true, palette = "forest").primary, dark.primary)
        }
    }

    private fun contrastRatio(foreground: Color, background: Color): Float {
        val first = foreground.luminance()
        val second = background.luminance()
        return (maxOf(first, second) + .05f) / (minOf(first, second) + .05f)
    }
}
