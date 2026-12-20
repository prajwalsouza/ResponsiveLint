import Foundation

/// One node of the app's accessibility tree, as XCUITest reports it, in screen points. The collector converts
/// XCUIElementSnapshot to this, so everything from here on is plain Swift that runs (and is tested) anywhere.
public struct RLNode: Sendable {
    public var role: String
    public var identifier: String
    public var label: String
    public var value: String
    public var placeholder: String
    public var frame: RLRect
    public var enabled: Bool
    public var focused: Bool
    public var children: [RLNode]
    public init(role: String, identifier: String = "", label: String = "", value: String = "", placeholder: String = "",
                frame: RLRect, enabled: Bool = true, focused: Bool = false, children: [RLNode] = []) {
        self.role = role; self.identifier = identifier; self.label = label; self.value = value; self.placeholder = placeholder
        self.frame = frame; self.enabled = enabled; self.focused = focused; self.children = children
    }
}

/// Where the simulated window sits on the real screen: screen = origin + logical × scale.
public struct RLGeometry: Sendable {
    public var originX: Double, originY: Double, scale: Double, width: Double, height: Double
    public init(originX: Double, originY: Double, scale: Double, width: Double, height: Double) {
        self.originX = originX; self.originY = originY; self.scale = scale; self.width = width; self.height = height
    }
    public func logical(_ r: RLRect) -> RLRect {
        RLRect(left: (r.left - originX) / scale, top: (r.top - originY) / scale, right: (r.right - originX) / scale, bottom: (r.bottom - originY) / scale)
    }
    public func pixels(_ r: RLRect, pxPerPt: Double) -> PixelRect {
        PixelRect(x0: Int(((originX + r.left * scale) * pxPerPt).rounded(.down)), y0: Int(((originY + r.top * scale) * pxPerPt).rounded(.down)),
                  x1: Int(((originX + r.right * scale) * pxPerPt).rounded(.up)), y1: Int(((originY + r.bottom * scale) * pxPerPt).rounded(.up)))
    }
    /// A pixel rectangle back to logical points.
    public func logical(_ p: PixelRect, pxPerPt: Double) -> RLRect {
        RLRect(left: (Double(p.x0) / pxPerPt - originX) / scale, top: (Double(p.y0) / pxPerPt - originY) / scale,
               right: (Double(p.x1) / pxPerPt - originX) / scale, bottom: (Double(p.y1) / pxPerPt - originY) / scale)
    }
}

/// What the system's accessibility audit said, with the frame of the element it named (screen points).
public struct RLAuditInput: Sendable {
    public var type: String, frame: RLRect?, label: String?, detail: String
    public init(type: String, frame: RLRect?, label: String?, detail: String) { self.type = type; self.frame = frame; self.label = label; self.detail = detail }
}

/// Turns one accessibility tree and its screenshot into the platform-neutral snapshot.
public enum Builder {
    public static let textRoles: Set<String> = ["staticText", "textView"]
    public static let tapRoles: Set<String> = ["button", "link", "switch", "toggle", "slider", "stepper", "textField", "secureTextField", "searchField",
        "cell", "tab", "menuButton", "popUpButton", "segment", "pickerWheel", "disclosureTriangle", "incrementArrow", "decrementArrow"]
    static let scrollRoles: Set<String> = ["scrollView", "table", "collectionView", "webView", "textView"]

    /// A placed node with everything the rules need.
    public struct Placed {
        public var node: RLNode
        public var key: String
        public var rect: RLRect            // logical points
        public var within: [String]
        public var scrolls: Bool
        public var ignore: [String]
        public var never: Bool
        public var z: Int
        public var hasTextChild: Bool
        public var hasImageChild: Bool
        public var text: String { let s = node.label.isEmpty ? node.value : node.label; return s.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
    }

    /// Strip ResponsiveLint markers from an identifier: "composer.mic rl-ignore=icon-size-inconsistency" → "composer.mic".
    public static func markers(_ identifier: String) -> (id: String, ignore: [String], never: Bool) {
        var ignore: [String] = [], never = false, rest: [Substring] = []
        for part in identifier.split(separator: " ") {
            if part == "rl-never" { never = true } else if part == "rl-ignore" { ignore.append("all") }
            else if part.hasPrefix("rl-ignore=") { ignore += part.dropFirst("rl-ignore=".count).split(separator: ",").map(String.init) }
            else { rest.append(part) }
        }
        return (rest.joined(separator: " "), ignore, never)
    }

    /// Walk the tree: stable keys, ancestors, scrolling, ignores. Drops the host's marker.
    public static func place(_ root: RLNode, geometry g: RLGeometry) -> [Placed] {
        var out: [Placed] = []
        var used = [String: Int]()
        var z = 0
        func unique(_ k: String) -> String {
            let n = (used[k] ?? 0) + 1
            used[k] = n
            return n == 1 ? k : "\(k)[\(n)]"
        }
        func visit(_ n: RLNode, parent: String, index: Int, within: [String], scrolls: Bool, ignore: [String], never: Bool) {
            if n.identifier == HostSpec.markerIdentifier { return }
            let m = markers(n.identifier)
            let label = n.label.trimmingCharacters(in: .whitespacesAndNewlines)
            let base: String
            if !m.id.isEmpty { base = "#" + m.id }
            else if !label.isEmpty && n.role != "application" && n.role != "window" && n.role != "other" { base = "\(n.role)(\"\(String(label.prefix(40)))\")" }
            else if n.role == "application" { base = "app" }
            else { base = "\(parent)>\(n.role):nth-child(\(index + 1))" }
            let key = unique(base)
            let ig = ignore + m.ignore
            let nv = never || m.never || n.identifier.contains("rl-never") || n.role == "alert"
            let hasText = n.children.contains { textRoles.contains($0.role) || $0.children.contains { textRoles.contains($0.role) } }
            let hasImage = n.children.contains { $0.role == "image" }
            out.append(Placed(node: n, key: key, rect: g.logical(n.frame), within: within, scrolls: scrolls, ignore: ig, never: nv, z: z,
                              hasTextChild: hasText, hasImageChild: hasImage))
            z += 1
            let sc = scrolls || scrollRoles.contains(n.role)
            for (i, c) in n.children.enumerated() { visit(c, parent: key, index: i, within: within + [key], scrolls: sc, ignore: ig, never: nv) }
        }
        visit(root, parent: "app", index: 0, within: [], scrolls: false, ignore: [], never: false)
        return out
    }

    static func symbolLike(_ s: String) -> Bool {
        // "square.and.pencil", "mic.fill": an SF Symbol name used as the label.
        s.range(of: #"^[a-z0-9]+(\.[a-z0-9]+)+$"#, options: .regularExpression) != nil
    }

    public struct Options: Sendable {
        public var spacingScale: [Double]?
        public var minTapTarget: Double?
        public init(spacingScale: [Double]? = nil, minTapTarget: Double? = nil) { self.spacingScale = spacingScale; self.minTapTarget = minTapTarget }
    }

    /// Fill the snapshot's texts, clips, controls, elements, icons and overflow.
    public static func fill(_ snap: inout RLSnapshot, root: RLNode, geometry g: RLGeometry, pixels: PixelBuffer?, pxPerPt: Double,
                            keyboard: RLRect?, audit: [RLAuditInput], options: Options = Options()) {
        let placed = place(root, geometry: g)
        let window = RLRect(left: 0, top: 0, right: g.width, bottom: g.height)
        // Leaves: text, controls and images that are on (or near) the screen.
        let leaves = placed.filter { p in
            let r = p.rect
            guard !r.isEmpty, r.width >= 1, r.height >= 1 else { return false }
            guard r.bottom > -g.height, r.top < 3 * g.height else { return false }
            if textRoles.contains(p.node.role) { return !p.text.isEmpty }
            return tapRoles.contains(p.node.role) || p.node.role == "image"
        }
        let screenLeaves = leaves.filter { !$0.rect.intersection(window).isEmpty }
        // A control's hit area is often larger than what it draws (a 48 pt button around a 17 pt glyph) and may
        // overlap a neighbour's text by design. Mask only what the control draws outside that neighbour's frame,
        // or the neighbour's text is cut short where the hit area reaches it.
        func masks(for p: Placed) -> [PixelRect] {
            screenLeaves.compactMap { o in
                guard o.key != p.key, !o.within.contains(p.key), !p.within.contains(o.key) else { return nil }
                let cut = o.rect.intersection(p.rect)
                guard !cut.isEmpty, !o.rect.contains(p.rect) else { return nil }
                // A real overlap (half of it covered) is what text-overlap looks for: do not hide it.
                if cut.area > 0.5 * p.rect.area { return nil }
                let whole = g.pixels(o.rect, pxPerPt: pxPerPt)
                guard tapRoles.contains(o.node.role), let pixels else { return whole }
                guard let own = Ink.read(pixels, rect: whole, masks: [g.pixels(p.rect, pxPerPt: pxPerPt)])?.ink else { return nil }
                return own
            }
        }
        func read(_ p: Placed) -> InkReading? {
            guard let pixels, !p.rect.intersection(window).isEmpty else { return nil }
            return Ink.read(pixels, rect: g.pixels(p.rect.intersection(window), pxPerPt: pxPerPt), masks: masks(for: p))
        }
        let px = pxPerPt * g.scale // pixels per logical point

        for p in leaves {
            let role = p.node.role
            let reading = read(p)
            // Is a button only a glyph? An image inside and no text; an SF Symbol name as its label; or ink that is one
            // compact shape (one or two column runs) while the label has several letters.
            var iconOnly = false
            if role != "image" && !textRoles.contains(role) && tapRoles.contains(role) && role != "textField" && role != "searchField" && role != "cell" {
                if p.hasImageChild && !p.hasTextChild { iconOnly = false } // the child image is the icon
                else if symbolLike(p.text) || p.text.isEmpty { iconOnly = true }
                else if let r = reading, r.bands.count == 1, let ink = r.ink, r.columnRuns <= 2, p.text.count >= 4 || r.columnRuns == 1,
                        Double(ink.width) <= 1.6 * Double(ink.height) { iconOnly = true }
            }
            snap.elements.append(RLElement(key: p.key, role: role, text: String(p.text.prefix(80)), rect: p.rect.rounded, scrolls: p.scrolls,
                                           enabled: p.node.enabled, focused: p.node.focused, ignore: p.ignore))
            if tapRoles.contains(role) {
                snap.controls.append(RLControl(key: p.key, text: String(p.text.prefix(60)), tag: role, rect: p.rect.rounded, visible: true,
                                               opacity: 1, enabled: p.node.enabled, ignore: p.ignore))
            }
            // Icons: images up to 64 pt, and glyph-only buttons.
            if (role == "image" && p.rect.width <= 64 && p.rect.height <= 64) || iconOnly {
                // The glyph's ink, for images too (a SwiftUI Image in a fixed frame draws a smaller glyph than its frame),
                // looking through a tinted plate behind the glyph.
                let glyph: InkReading? = pixels.flatMap { buf in p.rect.intersection(window).isEmpty ? nil :
                    Ink.glyph(buf, rect: g.pixels(p.rect.intersection(window), pxPerPt: pxPerPt), masks: masks(for: p), plates: role != "image") }
                let ink = (glyph ?? reading)?.ink.map { g.logical($0, pxPerPt: pxPerPt).rounded }
                let box = ink ?? p.rect.rounded
                let name = Builder.markers(p.node.identifier).id
                snap.icons.append(RLIcon(key: p.key, text: String(p.text.prefix(40)), name: name.isEmpty ? (symbolLike(p.text) ? p.text : nil) : name,
                                         rect: p.rect.rounded, box: box, boxKind: ink != nil ? "ink" : "frame", ink: ink,
                                         stroke: (glyph ?? reading)?.stroke.map { (($0 / px) * 100).rounded() / 100 }, ignore: p.ignore))
            }
            // Texts: static text, and controls that draw their own label.
            // A control drawn as a card or tile (SwiftUI combines its children into one label, "Garden, Three seedlings")
            // is not a label the text rules can judge: its ink is several blocks of different text. Only short
            // controls (up to two ink lines, no combined ", " label over a tall frame) count as drawing their label.
            let card = (reading?.bands.count ?? 1) > 2 || (p.text.contains(", ") && p.rect.height > 60)
            let drawsText = textRoles.contains(role) || (tapRoles.contains(role) && !iconOnly && !p.hasTextChild && !p.text.isEmpty && !card
                                                          && !["textField", "searchField", "secureTextField", "switch", "toggle", "slider", "stepper"].contains(role))
            if drawsText && !p.text.isEmpty {
                var rects: [RLRect] = []
                if let r = reading, !r.bands.isEmpty {
                    for b in r.bands {
                        var lr = g.logical(b, pxPerPt: pxPerPt)
                        let pad = 0.12 * lr.height
                        lr.top -= pad; lr.bottom += pad
                        rects.append(lr.rounded)
                    }
                } else { rects = [p.rect.rounded] }
                var contrast: RLContrast?
                if let r = reading, let fg = r.foreground, let ratio = r.ratio {
                    let tallest = r.bands.map { Double($0.height) / px }.max() ?? 0
                    contrast = RLContrast(ratio: ratio, fg: fg.hex, bg: r.background.hex, large: tallest >= 21)
                }
                snap.texts.append(RLText(key: p.key, text: String(p.text.prefix(200)), role: role, z: p.z, within: p.within, ignore: p.ignore,
                                         rects: rects, enabled: p.node.enabled, contrast: contrast))
            }
        }

        // Clipped text, as the accessibility audit reports it: match each issue to the text it names.
        let frames = Dictionary(leaves.map { ($0.key, $0.rect) }, uniquingKeysWith: { a, _ in a })
        for a in audit {
            snap.audit.append(RLAuditIssue(type: a.type, key: nil, text: a.label, detail: a.detail))
            guard let f = a.frame else { continue }
            let lf = g.logical(f)
            let score = { (t: RLText) -> Double in
                let r = frames[t.key] ?? lf
                let d = abs(r.left - lf.left) + abs(r.top - lf.top) + abs(r.right - lf.right) + abs(r.bottom - lf.bottom)
                return d - ((a.label.map { !$0.isEmpty && t.text.hasPrefix(String($0.prefix(20))) } ?? false) ? 4 : 0)
            }
            guard let t = snap.texts.min(by: { score($0) < score($1) }), score(t) < 6 else { continue }
            snap.audit[snap.audit.count - 1].key = t.key
            guard a.type == "textClipped", !snap.clips.contains(where: { $0.key == t.key }) else { continue }
            let oneLine = t.rects.count <= 1
            snap.clips.append(RLClip(key: t.key, text: String(t.text.prefix(60)), rect: lf.rounded, clipsX: oneLine, clipsY: !oneLine,
                                     ellipsis: oneLine, cut: true, contentWidth: nil, boxWidth: (lf.width * 10).rounded() / 10,
                                     contentHeight: nil, boxHeight: (lf.height * 10).rounded() / 10, kind: oneLine ? "truncated" : "maxLines",
                                     source: "accessibility audit", ignore: t.ignore))
        }

        // Content past the side of the window that no horizontal scroller holds.
        var culprits: [RLCulprit] = []
        var right = g.width, left = 0.0
        for p in leaves where !p.scrolls && (p.rect.right > g.width + 1 || p.rect.left < -1) && p.rect.bottom > 0 && p.rect.top < g.height {
            if p.ignore.contains("all") || p.ignore.contains("page-overflow") { continue }
            if culprits.contains(where: { c in p.within.contains(c.key) }) { continue }
            culprits.append(RLCulprit(key: p.key, text: String(p.text.prefix(60)), right: (p.rect.right * 10).rounded() / 10, ignore: p.ignore))
            right = max(right, p.rect.right); left = min(left, p.rect.left)
        }
        if !culprits.isEmpty {
            snap.overflow = RLOverflow(pageWidth: ((right - left) * 10).rounded() / 10, viewport: g.width, culprits: Array(culprits.prefix(5)))
        }
        snap.keyboard = keyboard.map { g.logical($0).rounded }
        snap.spacingScale = options.spacingScale
        snap.minTapTarget = options.minTapTarget
    }
}
