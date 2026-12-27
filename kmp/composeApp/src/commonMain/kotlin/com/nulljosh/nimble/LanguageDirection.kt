package com.nulljosh.nimble

import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.LayoutDirection

/** Mirrors the screens in Arabic and Hebrew (desktop does not do it by itself), and lets each question and answer
 *  take its direction from its own first letter, as on the web. Goes inside MaterialTheme, which sets the text style. */
@Composable
fun LanguageDirection(content: @Composable () -> Unit) {
    CompositionLocalProvider(
        LocalLayoutDirection provides if (isRightToLeft()) LayoutDirection.Rtl else LocalLayoutDirection.current,
        LocalTextStyle provides LocalTextStyle.current.copy(textDirection = TextDirection.Content),
        content = content,
    )
}
