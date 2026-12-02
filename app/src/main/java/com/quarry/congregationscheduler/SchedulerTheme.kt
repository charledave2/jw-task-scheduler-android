package com.quarry.congregationscheduler

import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.dp

/** Shared visual tokens for the scheduler’s Material 3 Expressive theme. */
object SchedulerSpacing {
    val xSmall = 4.dp
    val small = 8.dp
    val medium = 12.dp
    val large = 16.dp
    val xLarge = 20.dp
    val xxLarge = 24.dp
    val cardPadding = 16.dp
    val rowMinimumHeight = 56.dp
    val controlHeight = 48.dp
    val iconSize = 20.dp
    val avatarSize = 40.dp
}

private val SchedulerShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

internal val SchedulerFontFamily = FontFamily(
    Font(R.font.google_sans_regular, FontWeight.Normal),
    Font(R.font.google_sans_medium, FontWeight.Medium),
    Font(R.font.google_sans_semibold, FontWeight.SemiBold),
    Font(R.font.google_sans_bold, FontWeight.Bold)
)
private fun TextStyle.withSchedulerFont() = copy(fontFamily = SchedulerFontFamily)

private val BaseTypography = Typography()
private val SchedulerTypography = BaseTypography.copy(
    displayLarge = BaseTypography.displayLarge.withSchedulerFont(),
    displayMedium = BaseTypography.displayMedium.withSchedulerFont(),
    displaySmall = BaseTypography.displaySmall.withSchedulerFont(),
    headlineLarge = BaseTypography.headlineLarge.withSchedulerFont().copy(fontWeight = FontWeight.SemiBold),
    headlineMedium = BaseTypography.headlineMedium.withSchedulerFont().copy(fontWeight = FontWeight.SemiBold),
    headlineSmall = BaseTypography.headlineSmall.withSchedulerFont().copy(fontWeight = FontWeight.SemiBold),
    titleLarge = BaseTypography.titleLarge.withSchedulerFont().copy(fontWeight = FontWeight.SemiBold),
    titleMedium = BaseTypography.titleMedium.withSchedulerFont().copy(fontWeight = FontWeight.SemiBold),
    titleSmall = BaseTypography.titleSmall.withSchedulerFont(),
    bodyLarge = BaseTypography.bodyLarge.withSchedulerFont(),
    bodyMedium = BaseTypography.bodyMedium.withSchedulerFont(),
    bodySmall = BaseTypography.bodySmall.withSchedulerFont().copy(fontSize = 12.sp, lineHeight = 18.sp),
    labelLarge = BaseTypography.labelLarge.withSchedulerFont().copy(fontWeight = FontWeight.SemiBold),
    labelMedium = BaseTypography.labelMedium.withSchedulerFont().copy(fontSize = 12.sp, lineHeight = 16.sp),
    labelSmall = BaseTypography.labelSmall.withSchedulerFont().copy(fontSize = 12.sp, lineHeight = 16.sp)
)

internal data class SchedulerPaletteOption(val id: String, val label: String, val swatch: Color)
internal val SchedulerPaletteOptions = listOf(
    SchedulerPaletteOption("forest", "Forest", Color(0xFF2E6A45)),
    SchedulerPaletteOption("ocean", "Ocean", Color(0xFF315F8C)),
    SchedulerPaletteOption("teal", "Teal", Color(0xFF006B5F)),
    SchedulerPaletteOption("amber", "Amber", Color(0xFF6D5300)),
    SchedulerPaletteOption("terracotta", "Terracotta", Color(0xFFA44731)),
    SchedulerPaletteOption("graphite", "Graphite", Color(0xFF41464D))
)

private data class PaletteAccents(
    val primary: Color, val onPrimary: Color, val primaryContainer: Color, val onPrimaryContainer: Color,
    val secondary: Color, val onSecondary: Color, val secondaryContainer: Color, val onSecondaryContainer: Color,
    val tertiary: Color, val onTertiary: Color, val tertiaryContainer: Color, val onTertiaryContainer: Color
)

private fun paletteAccents(id: String, dark: Boolean) = when (id) {
    "ocean" -> if (dark) PaletteAccents(
        Color(0xFFA4C9F0), Color(0xFF17324B), Color(0xFF294B69), Color(0xFFD8EAFA),
        Color(0xFFB8CADB), Color(0xFF243746), Color(0xFF394F61), Color(0xFFD6E5F2),
        Color(0xFF9ED4D7), Color(0xFF00373A), Color(0xFF004F53), Color(0xFFB6ECEF)
    ) else PaletteAccents(
        Color(0xFF315F8C), Color.White, Color(0xFFD4E6F7), Color(0xFF0D1D2F),
        Color(0xFF496981), Color.White, Color(0xFFD5E8F1), Color(0xFF10212B),
        Color(0xFF22666A), Color.White, Color(0xFFB6ECEF), Color(0xFF002021)
    )
    "teal" -> if (dark) PaletteAccents(Color(0xFF80D5C4), Color(0xFF00382F), Color(0xFF005144), Color(0xFF9CF2DF), Color(0xFFB0CCC4), Color(0xFF203732), Color(0xFF354C45), Color(0xFFD0E8DF), Color(0xFFAFCBCB), Color(0xFF1C3535), Color(0xFF324B4B), Color(0xFFCAE7E6))
        else PaletteAccents(Color(0xFF006B5F), Color.White, Color(0xFF9CF2DF), Color(0xFF00201B), Color(0xFF4B635C), Color.White, Color(0xFFD0E8DF), Color(0xFF0A211B), Color(0xFF456364), Color.White, Color(0xFFCAE7E6), Color(0xFF062020))
    "amber" -> if (dark) PaletteAccents(Color(0xFFE8C66D), Color(0xFF352900), Color(0xFF564310), Color(0xFFF8E6A9), Color(0xFFD1C49E), Color(0xFF352F1F), Color(0xFF4D442E), Color(0xFFEDE1C2), Color(0xFFE0C2A5), Color(0xFF3E2D1C), Color(0xFF58432E), Color(0xFFF9DEBF))
        else PaletteAccents(Color(0xFF6D5300), Color.White, Color(0xFFF2E5B7), Color(0xFF241A00), Color(0xFF625B43), Color.White, Color(0xFFEDE1C2), Color(0xFF1F1B0D), Color(0xFF76573A), Color.White, Color(0xFFF9DEBF), Color(0xFF2B1708))
    "terracotta" -> if (dark) PaletteAccents(
        Color(0xFFFFB4A0), Color(0xFF5E1A0A), Color(0xFF783321), Color(0xFFFFDBD1),
        Color(0xFFE6C0AC), Color(0xFF422B20), Color(0xFF5A4133), Color(0xFFF2DED0),
        Color(0xFFE6C083), Color(0xFF402D08), Color(0xFF58421C), Color(0xFFFFE1AE)
    ) else PaletteAccents(
        Color(0xFFA44731), Color.White, Color(0xFFF2DED0), Color(0xFF38140D),
        Color(0xFF765648), Color.White, Color(0xFFF3E3D7), Color(0xFF2D1C13),
        Color(0xFF705425), Color.White, Color(0xFFFFE1AE), Color(0xFF281900)
    )
    "graphite" -> if (dark) PaletteAccents(
        Color(0xFFC3CAD3), Color(0xFF252B33), Color(0xFF3C444E), Color(0xFFE1E7EE),
        Color(0xFFC2C9D0), Color(0xFF292F35), Color(0xFF3F464E), Color(0xFFE5E8EC),
        Color(0xFFB9CCD0), Color(0xFF223236), Color(0xFF37484D), Color(0xFFD5E8EB)
    ) else PaletteAccents(
        Color(0xFF41464D), Color.White, Color(0xFFE5E8EC), Color(0xFF1B2027),
        Color(0xFF535D68), Color.White, Color(0xFFDFE4EA), Color(0xFF1A232C),
        Color(0xFF4C6267), Color.White, Color(0xFFD5E8EB), Color(0xFF14252A)
    )
    else -> if (dark) PaletteAccents(
            Color(0xFF96D5A9), Color(0xFF00391C), Color(0xFF12512E), Color(0xFFB1F1C5),
            Color(0xFFB7CBBD), Color(0xFF243529), Color(0xFF3A4B3F), Color(0xFFD3E8D8),
            Color(0xFFA0CFD7), Color(0xFF00363D), Color(0xFF1E4D54), Color(0xFFBBEBF2)
        )
        else PaletteAccents(
            Color(0xFF2E6A45), Color.White, Color(0xFFB0F1C2), Color(0xFF00210F),
            Color(0xFF516356), Color.White, Color(0xFFD3E8D8), Color(0xFF102016),
            Color(0xFF206480), Color.White, Color(0xFFC2E8FF), Color(0xFF001E2C)
        )
}

internal fun schedulerColorScheme(dark: Boolean, palette: String): ColorScheme {
    val accent = paletteAccents(palette, dark)
    val inverse = paletteAccents(palette, !dark)
    val colors = if (dark) darkColorScheme(
        primary = accent.primary, onPrimary = accent.onPrimary,
        primaryContainer = accent.primaryContainer, onPrimaryContainer = accent.onPrimaryContainer,
        secondary = accent.secondary, onSecondary = accent.onSecondary,
        secondaryContainer = accent.secondaryContainer, onSecondaryContainer = accent.onSecondaryContainer,
        tertiary = accent.tertiary, onTertiary = accent.onTertiary,
        tertiaryContainer = accent.tertiaryContainer, onTertiaryContainer = accent.onTertiaryContainer,
        background = Color(0xFF181C1A), onBackground = Color(0xFFDEE4E0), surface = Color(0xFF101411), onSurface = Color(0xFFDEE4E0),
        surfaceDim = Color(0xFF101411), surfaceBright = Color(0xFF383E3A),
        surfaceContainerLowest = Color(0xFF101411), surfaceContainerLow = Color(0xFF181C1A),
        surfaceContainer = Color(0xFF1C211E), surfaceContainerHigh = Color(0xFF272B28), surfaceContainerHighest = Color(0xFF313633),
        onSurfaceVariant = Color(0xFFBDCAC0), outline = Color(0xFF87948B), outlineVariant = Color(0xFF3E4941),
        surfaceVariant = Color(0xFF1C211E), surfaceTint = accent.primary,
        inverseSurface = Color(0xFFDEE4E0), inverseOnSurface = Color(0xFF2D312E), inversePrimary = inverse.primary
    ) else lightColorScheme(
        primary = accent.primary, onPrimary = accent.onPrimary,
        primaryContainer = accent.primaryContainer, onPrimaryContainer = accent.onPrimaryContainer,
        secondary = accent.secondary, onSecondary = accent.onSecondary,
        secondaryContainer = accent.secondaryContainer, onSecondaryContainer = accent.onSecondaryContainer,
        tertiary = accent.tertiary, onTertiary = accent.onTertiary,
        tertiaryContainer = accent.tertiaryContainer, onTertiaryContainer = accent.onTertiaryContainer,
        background = Color(0xFFF0F5EE), onBackground = Color(0xFF181D18), surface = Color(0xFFF6FBF4), onSurface = Color(0xFF181D18),
        surfaceDim = Color(0xFFD6DBD4), surfaceBright = Color(0xFFF6FBF4),
        surfaceContainerLowest = Color.White, surfaceContainerLow = Color(0xFFF0F5EE),
        surfaceContainer = Color(0xFFEAF0E8), surfaceContainerHigh = Color(0xFFE4EAE2), surfaceContainerHighest = Color(0xFFDEE4DC),
        outline = Color(0xFF707972), outlineVariant = Color(0xFFBFC9C0),
        surfaceVariant = Color(0xFFEAF0E8), onSurfaceVariant = Color(0xFF414941), surfaceTint = accent.primary,
        inverseSurface = Color(0xFF2D322D), inverseOnSurface = Color(0xFFEEF2EB), inversePrimary = inverse.primary
    )
    if (palette == "forest" || SchedulerPaletteOptions.none { it.id == palette }) return colors

    // Keep neutral surfaces quiet while reflecting the selected palette in both modes.
    fun tinted(neutral: Color): Color = lerp(neutral, accent.primary, .07f)
    return colors.copy(
        background = tinted(if (dark) Color(0xFF181A19) else Color(0xFFF4F4F4)),
        onBackground = if (dark) Color(0xFFE4E4E4) else Color(0xFF191919),
        surface = tinted(if (dark) Color(0xFF111212) else Color(0xFFFAFAFA)),
        surfaceDim = tinted(if (dark) Color(0xFF111212) else Color(0xFFDBDBDB)),
        surfaceBright = tinted(if (dark) Color(0xFF383939) else Color(0xFFFAFAFA)),
        surfaceContainerLowest = tinted(if (dark) Color(0xFF0C0D0D) else Color.White),
        surfaceContainerLow = tinted(if (dark) Color(0xFF181A19) else Color(0xFFF4F4F4)),
        surfaceContainer = tinted(if (dark) Color(0xFF1F2020) else Color(0xFFEEEEEE)),
        surfaceContainerHigh = tinted(if (dark) Color(0xFF282929) else Color(0xFFE8E8E8)),
        surfaceContainerHighest = tinted(if (dark) Color(0xFF323333) else Color(0xFFE2E2E2)),
        surfaceVariant = tinted(if (dark) Color(0xFF282929) else Color(0xFFE8E8E8)),
        onSurface = if (dark) Color(0xFFE4E4E4) else Color(0xFF191919),
        onSurfaceVariant = if (dark) Color(0xFFC8C8C8) else Color(0xFF444444),
        outline = tinted(if (dark) Color(0xFF909090) else Color(0xFF747474)),
        outlineVariant = tinted(if (dark) Color(0xFF454545) else Color(0xFFC6C6C6)),
        inverseSurface = if (dark) Color(0xFFE4E4E4) else Color(0xFF303030),
        inverseOnSurface = if (dark) Color(0xFF303030) else Color(0xFFF1F1F1)
    )
}

@Composable
fun SchedulerTheme(dark: Boolean, palette: String = "forest", content: @Composable () -> Unit) {
    val colors = remember(dark, palette) { schedulerColorScheme(dark, palette) }
    MaterialTheme(colorScheme = colors, typography = SchedulerTypography, shapes = SchedulerShapes, content = content)
}

internal object SchedulerMotion {
    fun enter() = tween<Float>(durationMillis = 180, delayMillis = 80, easing = LinearOutSlowInEasing)
    fun exit() = tween<Float>(durationMillis = 80)
    fun <T> spatial() = tween<T>(durationMillis = 260, easing = FastOutSlowInEasing)
    fun press() = spring<Float>(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMediumLow)

    fun fadeThrough() = (fadeIn(enter()) + scaleIn(spatial(), initialScale = .97f)) togetherWith fadeOut(exit())
}
