package dev.responsivelint.android

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** A rectangle in dp, window coordinates. */
data class Box(val left: Float, val top: Float, val right: Float, val bottom: Float) {
    val width get() = right - left
    val height get() = bottom - top
    fun cut(o: Box) = Box(max(left, o.left), max(top, o.top), min(right, o.right), min(bottom, o.bottom))
    val empty get() = width <= 0f || height <= 0f
}

class TextRecord(val key: String, val text: String, val rects: List<Box>, val within: List<String>, val z: Int,
                 val role: String, val ignore: List<String>, val pinned: Boolean = false, val lineTexts: List<String>? = null)
class ClipRecord(val key: String, val text: String, val rect: Box, val clipsX: Boolean, val clipsY: Boolean, val ellipsis: Boolean,
                 val contentWidth: Float, val boxWidth: Float, val contentHeight: Float, val boxHeight: Float, val hiddenLines: Int,
                 val kind: String = "hidden", val ignore: List<String> = emptyList())
class BoxRecord(val key: String, val parent: String?, val tag: String, val text: String, val sig: String, val rect: Box, val ink: Box,
                val lineHeight: Float, val lines: Int, val ignore: List<String>)
class ControlRecord(val key: String, val text: String, val tag: String, val rect: Box, val visible: Boolean, val opacity: Float, val ignore: List<String> = emptyList())
/** An icon (Compose Role.Image, an ImageView) up to 64 dp: for icon-size-inconsistency. */
class IconRecord(val key: String, val text: String, val rect: Box, val ignore: List<String>)
class Culprit(val key: String, val text: String, val right: Float, val ignore: List<String> = emptyList())

/**
 * One render in the platform-neutral snapshot format (docs/snapshot-format.md in the ResponsiveLint repo).
 * Coordinates are dp; `width` is the window width in dp.
 */
class Snapshot(val screen: String, val state: String, val render: Render, val density: Float, widthPx: Int, heightPx: Int) {
    val width = render.widthDp
    val height = render.heightDp
    val windowWidth = widthPx / density
    val windowHeight = heightPx / density
    val texts = mutableListOf<TextRecord>()
    val clips = mutableListOf<ClipRecord>()
    val controls = mutableListOf<ControlRecord>()
    val boxes = mutableListOf<BoxRecord>()
    val culprits = mutableListOf<Culprit>()
    val icons = mutableListOf<IconRecord>()
    var contentWidth = 0f
    var screenshot: String? = null
    var toolkit = "compose"

    fun toJson(): String = json().s

    private fun json() = Json.obj {
        "format" to "responsivelint-snapshot/1"
        "platform" to "android"
        "toolkit" to toolkit
        "screen" to screen
        "state" to Json.obj { "id" to "${ResponsiveLint.slug(screen)}/${ResponsiveLint.slug(state)}"; "label" to "$screen · $state" }
        "width" to width
        "height" to height
        "window" to Json.obj { "width" to r(windowWidth); "height" to r(windowHeight) }
        "fontScale" to render.fontScale
        "theme" to render.theme.name.lowercase()
        "locale" to render.locale
        "items" to render.items
        "density" to density
        "screenshot" to screenshot
        "texts" to texts.map { t -> Json.obj {
            "key" to t.key; "text" to t.text; "role" to t.role; "z" to t.z; "within" to t.within; "ignore" to t.ignore; "pinned" to t.pinned
            "rects" to t.rects.map(::box)
            if (t.lineTexts != null) "lineTexts" to t.lineTexts
        } }
        "clips" to clips.map { c -> Json.obj {
            "key" to c.key; "text" to c.text; "rect" to box(c.rect); "clipsX" to c.clipsX; "clipsY" to c.clipsY; "ellipsis" to c.ellipsis
            "contentWidth" to r(c.contentWidth); "boxWidth" to r(c.boxWidth); "contentHeight" to r(c.contentHeight); "boxHeight" to r(c.boxHeight)
            "hiddenLines" to c.hiddenLines; "kind" to c.kind; "ignore" to c.ignore
        } }
        "controls" to controls.map { c -> Json.obj {
            "key" to c.key; "text" to c.text; "tag" to c.tag; "rect" to box(c.rect); "visible" to c.visible; "opacity" to r(c.opacity); "ignore" to c.ignore
        } }
        "boxes" to boxes.map { b -> Json.obj {
            "key" to b.key; "parent" to b.parent; "tag" to b.tag; "text" to b.text; "sig" to b.sig; "rect" to box(b.rect); "ink" to box(b.ink)
            "border" to listOf(0, 0, 0, 0); "padding" to listOf(0, 0, 0, 0); "visible" to false; "lineHeight" to r(b.lineHeight); "lines" to b.lines
            "textAlign" to "start"; "display" to "block"; "overflow" to false; "ignore" to b.ignore
        } }
        "icons" to icons.map { i -> Json.obj { "key" to i.key; "text" to i.text; "rect" to box(i.rect); "ignore" to i.ignore } }
        "overflow" to (if (contentWidth > windowWidth + 1 && culprits.isNotEmpty()) Json.obj {
            "pageWidth" to r(contentWidth); "viewport" to r(windowWidth)
            "culprits" to culprits.take(5).map { c -> Json.obj { "key" to c.key; "text" to c.text; "right" to r(c.right); "ignore" to c.ignore } }
        } else null)
    }

    private fun r(v: Float) = (v * 10).roundToInt() / 10.0
    private fun box(b: Box) = Json.obj { "left" to r(b.left); "top" to r(b.top); "right" to r(b.right); "bottom" to r(b.bottom) }
}

/** A tiny JSON writer, so the library needs nothing beyond Robolectric and Compose. */
object Json {
    class Raw(val s: String)
    class Obj { val parts = mutableListOf<String>(); infix fun String.to(v: Any?) { parts += quote(this) + ":" + value(v) } }
    fun obj(build: Obj.() -> Unit) = Raw("{" + Obj().apply(build).parts.joinToString(",") + "}")
    fun value(v: Any?): String = when (v) {
        null -> "null"
        is Raw -> v.s
        is String -> quote(v)
        is Boolean -> v.toString()
        is Float -> if (v.isFinite()) ((v * 1000).roundToInt() / 1000.0).toString() else "null"
        is Double -> if (v.isFinite()) v.toString() else "null"
        is Number -> v.toString()
        is Iterable<*> -> "[" + v.joinToString(",") { value(it) } + "]"
        else -> quote(v.toString())
    }
    fun quote(s: String): String {
        val b = StringBuilder("\"")
        for (c in s) when {
            c == '"' -> b.append("\\\""); c == '\\' -> b.append("\\\\"); c == '\n' -> b.append("\\n"); c == '\r' -> b.append("\\r"); c == '\t' -> b.append("\\t")
            c < ' ' -> b.append("\\u%04x".format(c.code)); else -> b.append(c)
        }
        return b.append('"').toString()
    }
}
