package dev.responsivelint.android

import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.semantics

/** The Compose twin of the web's data-rl-ignore: rules to skip for this node and everything inside it. */
internal val IgnoreKey = SemanticsPropertyKey<String>("ResponsiveLintIgnore")

/** Skip ResponsiveLint rules here, for example `Modifier.responsiveLintIgnore("clipped-text")`. No rules means all. */
fun Modifier.responsiveLintIgnore(vararg rules: String): Modifier =
    semantics { this[IgnoreKey] = if (rules.isEmpty()) "all" else rules.joinToString(",") }
