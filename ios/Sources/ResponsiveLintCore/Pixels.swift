import Foundation

/// An RGBA8 image in memory (row-major, 4 bytes a pixel). The collector fills it from the device screenshot.
public struct PixelBuffer: Sendable {
    public let width: Int, height: Int
    public var data: [UInt8]
    public init(width: Int, height: Int, data: [UInt8]) { self.width = width; self.height = height; self.data = data }
    public init(width: Int, height: Int, fill: RGB) {
        self.width = width; self.height = height
        data = [UInt8](repeating: 255, count: width * height * 4)
        for i in 0..<(width * height) { data[i * 4] = fill.r; data[i * 4 + 1] = fill.g; data[i * 4 + 2] = fill.b }
    }
    @inline(__always) public func pixel(_ x: Int, _ y: Int) -> RGB {
        let i = (y * width + x) * 4
        return RGB(r: data[i], g: data[i + 1], b: data[i + 2])
    }
    public mutating func set(_ x: Int, _ y: Int, _ c: RGB) {
        let i = (y * width + x) * 4
        data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; data[i + 3] = 255
    }
    public mutating func fill(_ r: PixelRect, _ c: RGB) {
        for y in max(0, r.y0)..<min(height, r.y1) { for x in max(0, r.x0)..<min(width, r.x1) { set(x, y, c) } }
    }
}

public struct RGB: Hashable, Sendable {
    public var r: UInt8, g: UInt8, b: UInt8
    public init(r: UInt8, g: UInt8, b: UInt8) { self.r = r; self.g = g; self.b = b }
    public init(hex: UInt32) { r = UInt8((hex >> 16) & 255); g = UInt8((hex >> 8) & 255); b = UInt8(hex & 255) }
    public var hex: String { String(format: "#%02x%02x%02x", r, g, b) }
    /// The largest difference in one channel, 0–255.
    public func distance(_ o: RGB) -> Int { max(abs(Int(r) - Int(o.r)), abs(Int(g) - Int(o.g)), abs(Int(b) - Int(o.b))) }
}

/// Pixel rectangle, half-open: x0..<x1, y0..<y1.
public struct PixelRect: Equatable, Sendable {
    public var x0: Int, y0: Int, x1: Int, y1: Int
    public init(x0: Int, y0: Int, x1: Int, y1: Int) { self.x0 = x0; self.y0 = y0; self.x1 = x1; self.y1 = y1 }
    public var width: Int { x1 - x0 }
    public var height: Int { y1 - y0 }
    public func contains(_ x: Int, _ y: Int) -> Bool { x >= x0 && x < x1 && y >= y0 && y < y1 }
}

/// WCAG 2 relative luminance and contrast ratio.
public enum Contrast {
    public static func luminance(_ c: RGB) -> Double {
        func ch(_ v: UInt8) -> Double { let s = Double(v) / 255; return s <= 0.03928 ? s / 12.92 : pow((s + 0.055) / 1.055, 2.4) }
        return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b)
    }
    public static func ratio(_ a: RGB, _ b: RGB) -> Double {
        let la = luminance(a), lb = luminance(b)
        return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
    }
}

/// What the render shows inside one element's box: its background, its ink (text or glyph), the lines of ink,
/// and how thick the strokes are.
public struct InkReading: Sendable {
    /// The most common colour: the background.
    public var background: RGB
    /// The ink colour with the highest contrast that covers enough pixels to be the text, not noise.
    public var foreground: RGB?
    public var ratio: Double?
    /// One band per line of ink, top to bottom, each with the horizontal extent of its ink.
    public var bands: [PixelRect]
    /// The extent of all ink.
    public var ink: PixelRect?
    public var inkPixels: Int
    /// Ink pixels that touch a non-ink pixel: the outline. Stroke thickness ≈ 2 × inkPixels ÷ outline.
    public var outline: Int
    /// Runs of columns with ink in the first band: about one per glyph for text, one or two for an icon.
    public var columnRuns: Int
    public var stroke: Double? { outline > 0 && inkPixels > 0 ? 2 * Double(inkPixels) / Double(outline) : nil }
}

public enum Ink {
    /// How far (largest channel difference) a pixel must be from the background to count as ink.
    public static let threshold = 40

    /// An icon's glyph. A glyph-only button may draw a tinted plate (a circle or pill) behind its glyph; then the
    /// plate's whole extent reads as ink, or the plate is the most common colour and the page around it reads as ink.
    /// Either way the glyph is what sits inside the plate: the page colour is the commonest colour on the rect's
    /// border, the plate is everything else, and when that fills most of its own box the glyph is read again
    /// inside the plate's inscribed square with the plate as background.
    public static func glyph(_ buf: PixelBuffer, rect: PixelRect, masks: [PixelRect] = [], plates: Bool = true) -> InkReading? {
        let outer = read(buf, rect: rect, masks: masks)
        guard plates else { return outer }
        let r = PixelRect(x0: max(0, rect.x0), y0: max(0, rect.y0), x1: min(buf.width, rect.x1), y1: min(buf.height, rect.y1))
        guard r.width >= 8, r.height >= 8 else { return outer }
        var border = [Int: (n: Int, c: RGB)]()
        func note(_ x: Int, _ y: Int) {
            let c = buf.pixel(x, y), k = (Int(c.r) >> 3) << 10 | (Int(c.g) >> 3) << 5 | (Int(c.b) >> 3)
            border[k] = ((border[k]?.n ?? 0) + 1, c)
        }
        for x in r.x0..<r.x1 { note(x, r.y0); note(x, r.y1 - 1) }
        for y in r.y0..<r.y1 { note(r.x0, y); note(r.x1 - 1, y) }
        guard let page = border.values.max(by: { $0.n < $1.n })?.c else { return outer }
        var x0 = Int.max, y0 = Int.max, x1 = Int.min, y1 = Int.min, off = 0
        for y in r.y0..<r.y1 { for x in r.x0..<r.x1 where buf.pixel(x, y).distance(page) >= threshold {
            off += 1; x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x + 1); y1 = max(y1, y + 1)
        } }
        guard off > 0, x1 - x0 >= 8, y1 - y0 >= 8 else { return outer }
        // A plate spans most of the button; a filled symbol (a solid circle with a tick) is glyph-sized inside it.
        guard Double(min(x1 - x0, y1 - y0)) >= 0.6 * Double(min(r.width, r.height)) else { return outer }
        // A circle fills π/4 of its box, a pill more; an outline glyph far less.
        guard Double(off) / Double((x1 - x0) * (y1 - y0)) > 0.6 else { return outer }
        let ix = (x1 - x0) * 3 / 20, iy = (y1 - y0) * 3 / 20
        let inside = PixelRect(x0: x0 + ix, y0: y0 + iy, x1: x1 - ix, y1: y1 - iy)
        guard let inner = read(buf, rect: inside, masks: masks), let g = inner.ink,
              g.width * g.height < Int(0.8 * Double(inside.width * inside.height)) else { return outer }
        return inner
    }

    /// Read the ink in `rect`, skipping pixels inside `masks` (other elements drawn over or beside it).
    public static func read(_ buf: PixelBuffer, rect: PixelRect, masks: [PixelRect] = []) -> InkReading? {
        let r = PixelRect(x0: max(0, rect.x0), y0: max(0, rect.y0), x1: min(buf.width, rect.x1), y1: min(buf.height, rect.y1))
        guard r.width >= 2, r.height >= 2 else { return nil }
        let masked = { (x: Int, y: Int) in masks.contains { $0.contains(x, y) } }
        // Histogram of colours, 5 bits a channel.
        var counts = [Int: (n: Int, r: Int, g: Int, b: Int)]()
        var total = 0
        for y in r.y0..<r.y1 {
            for x in r.x0..<r.x1 where masks.isEmpty || !masked(x, y) {
                let c = buf.pixel(x, y)
                let k = (Int(c.r) >> 3) << 10 | (Int(c.g) >> 3) << 5 | (Int(c.b) >> 3)
                let v = counts[k] ?? (0, 0, 0, 0)
                counts[k] = (v.n + 1, v.r + Int(c.r), v.g + Int(c.g), v.b + Int(c.b))
                total += 1
            }
        }
        guard total > 0, let top = counts.max(by: { $0.value.n < $1.value.n }) else { return nil }
        let avg = { (v: (n: Int, r: Int, g: Int, b: Int)) in RGB(r: UInt8(v.r / v.n), g: UInt8(v.g / v.n), b: UInt8(v.b / v.n)) }
        let bg = avg(top.value)
        // Foreground: the colour that contrasts most with the background among those common enough to be strokes
        // rather than anti-aliasing (which spreads over many in-between colours, each rare).
        let minCount = max(3, Int(Double(total) * 0.004))
        var fg: RGB?
        var best = 1.0
        for (k, v) in counts where k != top.key && v.n >= minCount {
            let c = avg(v)
            guard c.distance(bg) >= threshold else { continue }
            let q = Contrast.ratio(c, bg)
            if q > best { best = q; fg = c }
        }
        // Ink mask.
        let w = r.width, h = r.height
        var inkMask = [Bool](repeating: false, count: w * h)
        var inkPixels = 0
        var rowInk = [Int](repeating: 0, count: h)
        for y in 0..<h {
            for x in 0..<w {
                let px = r.x0 + x, py = r.y0 + y
                if !masks.isEmpty && masked(px, py) { continue }
                if buf.pixel(px, py).distance(bg) >= threshold { inkMask[y * w + x] = true; inkPixels += 1; rowInk[y] += 1 }
            }
        }
        var outline = 0
        for y in 0..<h {
            for x in 0..<w where inkMask[y * w + x] {
                let edge = x == 0 || y == 0 || x == w - 1 || y == h - 1 || !inkMask[y * w + x - 1] || !inkMask[y * w + x + 1] || !inkMask[(y - 1) * w + x] || !inkMask[(y + 1) * w + x]
                if edge { outline += 1 }
            }
        }
        // Bands: runs of rows with ink. Small bands (the dot of an i, an accent, an underline) join their nearest
        // neighbour, so each band is one line of text.
        var raw: [(Int, Int)] = []
        var start: Int?
        for y in 0...h {
            let on = y < h && rowInk[y] > 0
            if on && start == nil { start = y }
            if !on, let s = start { raw.append((s, y)); start = nil }
        }
        let tallest = raw.map { $0.1 - $0.0 }.max() ?? 0
        var merged = raw
        var changed = true
        while changed && merged.count > 1 {
            changed = false
            if let i = merged.indices.min(by: { (merged[$0].1 - merged[$0].0) < (merged[$1].1 - merged[$1].0) }),
               Double(merged[i].1 - merged[i].0) < 0.4 * Double(tallest) {
                let gapUp = i > 0 ? merged[i].0 - merged[i - 1].1 : Int.max
                let gapDown = i < merged.count - 1 ? merged[i + 1].0 - merged[i].1 : Int.max
                let j = gapUp <= gapDown ? i - 1 : i + 1
                if j >= 0 && j < merged.count && min(gapUp, gapDown) <= max(2, tallest / 2) {
                    let a = merged[min(i, j)], b = merged[max(i, j)]
                    merged.replaceSubrange(min(i, j)...max(i, j), with: [(a.0, b.1)])
                    changed = true
                }
            }
        }
        var bands: [PixelRect] = []
        var inkBox: PixelRect?
        var runs = 0
        for (bi, (y0, y1)) in merged.enumerated() {
            var lx = Int.max, rx = Int.min
            var cols = [Bool](repeating: false, count: w)
            for y in y0..<y1 { for x in 0..<w where inkMask[y * w + x] { lx = min(lx, x); rx = max(rx, x); cols[x] = true } }
            guard lx <= rx else { continue }
            if bi == 0 {
                var inRun = false
                for x in 0..<w { if cols[x] && !inRun { runs += 1 }; inRun = cols[x] }
            }
            let band = PixelRect(x0: r.x0 + lx, y0: r.y0 + y0, x1: r.x0 + rx + 1, y1: r.y0 + y1)
            bands.append(band)
            inkBox = inkBox.map { PixelRect(x0: min($0.x0, band.x0), y0: min($0.y0, band.y0), x1: max($0.x1, band.x1), y1: max($0.y1, band.y1)) } ?? band
        }
        return InkReading(background: bg, foreground: fg, ratio: fg.map { Contrast.ratio($0, bg) }, bands: bands, ink: inkBox,
                          inkPixels: inkPixels, outline: outline, columnRuns: runs)
    }
}
