package dev.responsivelint.android

import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.TextLayoutResult
import kotlin.math.max

/**
 * Reads a Compose screen from its unmerged semantics tree: every Text with its line boxes (from the
 * GetTextLayoutResult action), whether the text was cut or ellipsized, and every clickable control.
 */
internal class ComposeReader(private val snap: Snapshot, private val root: ViewRootForTest) {
    private val d = snap.density
    private var order = 0

    /** Placed nodes, for the spacing rules: key, parent key, box, role and the roles of its children. */
    private class Node(val key: String, val parent: String?, val box: Box, val role: String, val sig: String, val ignore: List<String>)
    private val nodes = mutableListOf<Node>()

    fun read() {
        val top = root.semanticsOwner.unmergedRootSemanticsNode
        visit(top, "root", emptyList(), emptyList(), false, false)
        // A box per node that holds text: its bounds and the extent of the text drawn inside it. Compose does not
        // expose backgrounds or padding through semantics, so these boxes count as having no visible edges, and
        // only the alignment, rhythm and proximity rules apply.
        for (n in nodes) {
            val inside = snap.texts.filter { it.key == n.key || it.within.contains(n.key) }
            if (inside.isEmpty() || n.box.width < 4 || n.box.height < 4) continue
            val rs = inside.flatMap { it.rects }
            val ink = Box(rs.minOf { it.left }, rs.minOf { it.top }, rs.maxOf { it.right }, rs.maxOf { it.bottom })
            val lh = inside.first().rects.first().height
            snap.boxes += BoxRecord(n.key, n.parent, n.role, inside.first().text.take(60), n.sig, n.box, ink, lh,
                maxOf(1, Math.round(ink.height / maxOf(1f, lh))), n.ignore)
        }
    }

    private fun boxOf(n: SemanticsNode): Box { val b = n.boundsInRoot; return Box(b.left / d, b.top / d, b.right / d, b.bottom / d) }

    /** The node's laid-out box before ancestors clip it. */
    private fun fullBoxOf(n: SemanticsNode): Box {
        val p = n.positionInRoot
        return Box(p.x / d, p.y / d, (p.x + n.size.width) / d, (p.y + n.size.height) / d)
    }

    private fun visit(n: SemanticsNode, key: String, within: List<String>, ignore: List<String>, scrollX: Boolean, scrollY: Boolean) {
        val c = n.config
        val ig = ignore + (c.getOrNull(IgnoreKey)?.split(Regex("[\\s,]+"))?.filter { it.isNotEmpty() } ?: emptyList())
        val sx = scrollX || c.getOrNull(SemanticsProperties.HorizontalScrollAxisRange) != null
        val sy = scrollY || c.getOrNull(SemanticsProperties.VerticalScrollAxisRange) != null
        val visible = n.layoutInfo.isPlaced && c.getOrNull(SemanticsProperties.HideFromAccessibility) == null
        val box = boxOf(n)
        val full = fullBoxOf(n)
        val z = order++

        // Content past the right edge of the window, not inside a horizontal scroller: report the outermost.
        if (visible && !sx && "all" !in ig && "page-overflow" !in ig && full.right > snap.windowWidth + 1 && full.width > 0 && snap.culprits.none { within.contains(it.key) }) {
            snap.contentWidth = max(snap.contentWidth, full.right)
            snap.culprits += Culprit(key, label(n).ifEmpty { "node" }, full.right, ig)
        }

        val texts = c.getOrNull(SemanticsProperties.Text)
        if (visible && texts != null && c.getOrNull(SemanticsProperties.EditableText) == null && box.width > 2 && box.height > 2) {
            val text = texts.joinToString(" ") { it.text }.replace(Regex("\\s+"), " ").trim()
            val layout = textLayout(n)
            if (text.isNotEmpty()) {
                val rects = mutableListOf<Box>()
                if (layout != null) {
                    for (i in 0 until layout.lineCount) {
                        val line = Box(full.left + layout.getLineLeft(i) / d, full.top + layout.getLineTop(i) / d,
                            full.left + layout.getLineRight(i) / d, full.top + layout.getLineBottom(i) / d)
                        if (line.width < 1 || line.height < 1) continue
                        val cut = line.cut(box)
                        if (!cut.empty) rects += cut
                    }
                } else rects += box
                // Floating content (a button over a list) sits outside the scroller: like the web's fixed elements,
                // it is not compared with the text that scrolls under it.
                // What each line says, so a word split across lines can be quoted ("Tod" / "ay").
                val lineTexts = layout?.let { l ->
                    val all = l.layoutInput.text.text
                    (0 until l.lineCount).map { i -> all.substring(l.getLineStart(i), l.getLineEnd(i)).trim() }
                }
                if (rects.isNotEmpty()) snap.texts += TextRecord(key, text, rects, within, z, roleOf(n), ig, pinned = !(sx || sy), lineTexts = lineTexts)
                clip(n, key, text, box, full, layout, sx, sy, ig)
            }
        }

        // Icons (Icon and Image with a content description carry Role.Image), for icon-size-inconsistency.
        if (visible && c.getOrNull(SemanticsProperties.Role) == Role.Image && full.width in 4f..64f && full.height in 4f..64f) {
            snap.icons += IconRecord(key, label(n), full, ig)
        }

        val clickable = c.getOrNull(SemanticsActions.OnClick) != null && c.getOrNull(SemanticsProperties.Disabled) == null
        if (visible && clickable && box.width >= 4 && box.height >= 4) {
            snap.controls += ControlRecord(key, label(n), roleOf(n), box, visible = true, opacity = 1f, ignore = ig)
        }

        val kids = n.children
        if (visible) nodes += Node(key, within.lastOrNull(), box, roleOf(n), roleOf(n) + ">" + kids.joinToString(",") { roleOf(it) }, ig)
        kids.forEachIndexed { i, k ->
            val tag = k.config.getOrNull(SemanticsProperties.TestTag)
            val childKey = if (tag != null) "#$tag" else "$key>${roleOf(k)}:nth-child(${i + 1})"
            visit(k, childKey, within + key, ig, sx, sy)
        }
    }

    /**
     * Text that does not fit: the layout overflowed its box (Clip), was ellipsized, or an ancestor's clip cuts
     * the laid-out box where no scroller explains it.
     */
    private fun clip(n: SemanticsNode, key: String, text: String, box: Box, full: Box, layout: TextLayoutResult?, sx: Boolean, sy: Boolean, ignore: List<String>) {
        var contentW = full.width; var contentH = full.height
        var cx = false; var cy = false; var ellipsis = false; var hidden = 0
        if (layout != null) {
            for (i in 0 until layout.lineCount) if (layout.isLineEllipsized(i)) ellipsis = true
            val mp = layout.multiParagraph
            if (layout.didOverflowWidth) { cx = true; contentW = max(contentW, mp.maxIntrinsicWidth / d) }
            // One line that does not fit loses its end: that is a horizontal cut, however Compose got there
            // (softWrap = false, or maxLines = 1).
            val oneLine = layout.lineCount == 1 && (mp.didExceedMaxLines || layout.didOverflowWidth) && mp.intrinsics.maxIntrinsicWidth > layout.size.width + 2
            if (oneLine) { cx = true; contentW = max(contentW, mp.intrinsics.maxIntrinsicWidth / d) }
            else if (layout.didOverflowHeight) {
                cy = true
                contentH = max(mp.height / d, full.height)
                // Lines dropped by maxLines: the cut is as tall as the lines that are missing.
                if (mp.didExceedMaxLines && layout.lineCount > 0) {
                    // Roughly how many lines the whole text needs at this width, from its one-line width.
                    val last = layout.lineCount - 1
                    val lineH = (layout.getLineBottom(last) - layout.getLineTop(last)) / d
                    val needed = kotlin.math.ceil(mp.intrinsics.maxIntrinsicWidth / max(1f, layout.size.width.toFloat())).toInt()
                    hidden = max(1, needed - layout.lineCount)
                    contentH = full.height + hidden * lineH
                }
            }
        }
        // An ancestor's clip, not a scroller and not the window edge.
        val edgeX = box.left <= 0.5f || box.right >= snap.windowWidth - 0.5f
        val edgeY = box.top <= 0.5f || box.bottom >= snap.windowHeight - 0.5f
        if (!sx && !edgeX && box.width < full.width - 2) { cx = true; contentW = max(contentW, full.width) }
        if (!sy && !edgeY && box.height < full.height - 2) { cy = true; contentH = max(contentH, full.height) }
        if (ellipsis && !cx && !cy) { cx = true; contentW = max(contentW, box.width + 3) }
        // Rounding makes the layout a fraction wider than its box; only a real cut counts.
        if (!ellipsis && !(cx && contentW > box.width + 2) && !(cy && contentH > box.height + 2)) return
        // How it is cut: an ellipsis, lines dropped by maxLines, or the box (its own size or an ancestor's clip).
        val kind = when { ellipsis -> "ellipsis"; hidden > 0 -> "maxLines"; else -> "hidden" }
        snap.clips += ClipRecord(key, text.take(60), box, cx, cy, ellipsis, contentW, box.width, contentH, box.height, hidden, kind, ignore)
    }

    private fun textLayout(n: SemanticsNode): TextLayoutResult? {
        val action = n.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action ?: return null
        val out = mutableListOf<TextLayoutResult>()
        return try { if (action(out)) out.firstOrNull() else null } catch (e: Throwable) { null }
    }

    private fun roleOf(n: SemanticsNode): String {
        val c = n.config
        c.getOrNull(SemanticsProperties.Role)?.let { return it.toString().lowercase() }
        return when {
            c.getOrNull(SemanticsProperties.Text) != null -> "text"
            c.getOrNull(SemanticsActions.OnClick) != null -> "clickable"
            else -> "node"
        }
    }

    private fun label(n: SemanticsNode): String {
        val c = n.config
        val s = c.getOrNull(SemanticsProperties.ContentDescription)?.joinToString(" ")
            ?: c.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text }
            ?: n.children.firstNotNullOfOrNull { k -> k.config.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text } }
            ?: ""
        return s.replace(Regex("\\s+"), " ").trim().take(60)
    }
}

/** Reads a View screen: TextViews with their line boxes and ellipsis, clickable views with their opacity. */
internal class ViewReader(private val snap: Snapshot) {
    private val d = snap.density
    private var order = 0
    private val loc = IntArray(2)

    fun read(view: View) { snap.toolkit = "views"; visit(view, "root", emptyList(), 1f) }

    private fun boxOf(v: View): Box {
        v.getLocationInWindow(loc)
        return Box(loc[0] / d, loc[1] / d, (loc[0] + v.width) / d, (loc[1] + v.height) / d)
    }

    private fun visit(v: View, key: String, within: List<String>, alpha: Float, inScroller: Boolean = false) {
        if (v.visibility != View.VISIBLE) return
        val a = alpha * v.alpha
        val full = boxOf(v)
        val shown = android.graphics.Rect()
        val anyShown = v.getGlobalVisibleRect(shown)
        val box = if (anyShown) Box(shown.left / d, shown.top / d, shown.right / d, shown.bottom / d) else Box(0f, 0f, 0f, 0f)
        val z = order++
        val scrollsX = v.canScrollHorizontally(1) || v.canScrollHorizontally(-1) || v is android.widget.HorizontalScrollView

        if (!inScroller && full.right > snap.windowWidth + 1 && full.width > 0 && snap.culprits.none { within.contains(it.key) }) {
            snap.contentWidth = max(snap.contentWidth, full.right)
            snap.culprits += Culprit(key, label(v), full.right)
        }

        if (v is TextView && a >= 0.05f && anyShown && box.width > 2 && box.height > 2) {
            val text = (v.text ?: "").toString().replace(Regex("\\s+"), " ").trim()
            val layout = v.layout
            if (text.isNotEmpty() && layout != null) {
                val ox = full.left + v.totalPaddingLeft / d - v.scrollX / d
                val oy = full.top + v.totalPaddingTop / d - v.scrollY / d
                val rects = (0 until layout.lineCount).map { i ->
                    Box(ox + layout.getLineLeft(i) / d, oy + layout.getLineTop(i) / d, ox + layout.getLineRight(i) / d, oy + layout.getLineBottom(i) / d)
                }.filter { it.width >= 1 && it.height >= 1 }.map { it.cut(box) }.filter { !it.empty }
                if (rects.isNotEmpty()) snap.texts += TextRecord(key, text, rects, within, z, "text", emptyList())
                val ellipsized = (0 until layout.lineCount).any { layout.getEllipsisCount(it) > 0 }
                val contentH = layout.height / d + v.totalPaddingTop / d + v.totalPaddingBottom / d
                val cy = contentH > full.height + 2 || box.height < full.height - 2
                val cx = box.width < full.width - 2
                if (ellipsized || cx || cy) snap.clips += ClipRecord(key, text.take(60), box, cx || ellipsized, cy, ellipsized,
                    if (ellipsized) full.width + 3 else full.width, box.width, max(contentH, full.height), box.height, 0,
                    if (ellipsized) "ellipsis" else "hidden")
            }
        }

        if (v is android.widget.ImageView && a >= 0.05f && anyShown && full.width in 4f..64f && full.height in 4f..64f) {
            snap.icons += IconRecord(key, label(v), full, emptyList())
        }

        if (v.isClickable && v.isEnabled && anyShown && box.width >= 4 && box.height >= 4) {
            snap.controls += ControlRecord(key, label(v), v.javaClass.simpleName.lowercase(), box, visible = a >= 0.1f, opacity = a)
        }

        if (v is ViewGroup) for (i in 0 until v.childCount) {
            val k = v.getChildAt(i)
            val id = if (k.id != View.NO_ID) try { k.resources.getResourceEntryName(k.id) } catch (e: Exception) { null } else null
            val childKey = if (id != null) "#$id" else "$key>${k.javaClass.simpleName.lowercase()}:nth-child(${i + 1})"
            visit(k, childKey, within + key, a, inScroller || scrollsX)
        }
    }

    private fun label(v: View): String {
        val s = v.contentDescription?.toString() ?: (v as? TextView)?.text?.toString()
            ?: (v as? ViewGroup)?.let { g -> (0 until g.childCount).firstNotNullOfOrNull { (g.getChildAt(it) as? TextView)?.text?.toString() } } ?: ""
        return s.replace(Regex("\\s+"), " ").trim().take(60)
    }
}
