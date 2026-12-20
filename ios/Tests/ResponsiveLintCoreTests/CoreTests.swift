import XCTest
@testable import ResponsiveLintCore

final class ContrastTests: XCTestCase {
    func testWCAGRatios() {
        XCTAssertEqual(Contrast.ratio(RGB(hex: 0x000000), RGB(hex: 0xffffff)), 21, accuracy: 0.01)
        XCTAssertEqual(Contrast.ratio(RGB(hex: 0x777777), RGB(hex: 0xffffff)), 4.48, accuracy: 0.02)
        XCTAssertEqual(Contrast.ratio(RGB(hex: 0xffffff), RGB(hex: 0xffffff)), 1, accuracy: 0.001)
    }
}

/// Draws "text" as bars: each line is a row of glyph-like blocks with gaps between them.
func drawLines(_ buf: inout PixelBuffer, x: Int, y: Int, lines: Int, lineHeight: Int, inkHeight: Int, glyphs: Int, color: RGB) {
    for l in 0..<lines {
        for gi in 0..<glyphs {
            let gx = x + gi * 12
            buf.fill(PixelRect(x0: gx, y0: y + l * lineHeight, x1: gx + 8, y1: y + l * lineHeight + inkHeight), color)
        }
    }
}

final class InkTests: XCTestCase {
    func testLinesForegroundAndContrast() {
        var buf = PixelBuffer(width: 200, height: 100, fill: RGB(hex: 0xffffff))
        drawLines(&buf, x: 10, y: 10, lines: 3, lineHeight: 24, inkHeight: 16, glyphs: 10, color: RGB(hex: 0x111111))
        let r = Ink.read(buf, rect: PixelRect(x0: 0, y0: 0, x1: 200, y1: 100))!
        XCTAssertEqual(r.bands.count, 3)
        XCTAssertEqual(r.background, RGB(hex: 0xffffff))
        XCTAssertEqual(r.foreground, RGB(hex: 0x111111))
        XCTAssertGreaterThan(r.ratio!, 18)
        XCTAssertEqual(r.columnRuns, 10, "one run per glyph")
        XCTAssertEqual(r.bands[0], PixelRect(x0: 10, y0: 10, x1: 126, y1: 26))
    }

    func testLowContrastText() {
        var buf = PixelBuffer(width: 120, height: 40, fill: RGB(hex: 0xffffff))
        drawLines(&buf, x: 4, y: 10, lines: 1, lineHeight: 20, inkHeight: 14, glyphs: 8, color: RGB(hex: 0xc4c4c4))
        let r = Ink.read(buf, rect: PixelRect(x0: 0, y0: 0, x1: 120, y1: 40))!
        XCTAssertEqual(r.bands.count, 1)
        XCTAssertLessThan(r.ratio!, 2)
    }

    func testDotsAndAccentsJoinTheirLine() {
        var buf = PixelBuffer(width: 100, height: 40, fill: RGB(hex: 0xffffff))
        buf.fill(PixelRect(x0: 10, y0: 4, x1: 13, y1: 7), RGB(hex: 0))      // the dot of an i
        buf.fill(PixelRect(x0: 10, y0: 10, x1: 60, y1: 26), RGB(hex: 0))   // the line
        let r = Ink.read(buf, rect: PixelRect(x0: 0, y0: 0, x1: 100, y1: 40))!
        XCTAssertEqual(r.bands.count, 1)
        XCTAssertEqual(r.bands[0].y0, 4)
    }

    func testStrokeThickness() {
        // An outlined square drawn with a 4 px stroke, and one with a 2 px stroke: the measure follows the stroke.
        func ring(_ t: Int) -> Double {
            var buf = PixelBuffer(width: 60, height: 60, fill: RGB(hex: 0xffffff))
            buf.fill(PixelRect(x0: 10, y0: 10, x1: 50, y1: 50), RGB(hex: 0))
            buf.fill(PixelRect(x0: 10 + t, y0: 10 + t, x1: 50 - t, y1: 50 - t), RGB(hex: 0xffffff))
            return Ink.read(buf, rect: PixelRect(x0: 0, y0: 0, x1: 60, y1: 60))!.stroke!
        }
        XCTAssertEqual(ring(4), 4, accuracy: 0.6)
        XCTAssertEqual(ring(2), 2, accuracy: 0.4)
        XCTAssertGreaterThan(ring(4), 1.5 * ring(2))
    }

    func testMasksHideOtherElements() {
        var buf = PixelBuffer(width: 100, height: 60, fill: RGB(hex: 0xffffff))
        buf.fill(PixelRect(x0: 0, y0: 0, x1: 80, y1: 14), RGB(hex: 0))     // a neighbour's ink at the top
        buf.fill(PixelRect(x0: 0, y0: 30, x1: 80, y1: 44), RGB(hex: 0))    // our line
        let r = Ink.read(buf, rect: PixelRect(x0: 0, y0: 0, x1: 100, y1: 60), masks: [PixelRect(x0: 0, y0: 0, x1: 100, y1: 20)])!
        XCTAssertEqual(r.bands.count, 1)
    }
}

final class SafetyTests: XCTestCase {
    func testDeniedNames() {
        for s in ["Send", "composer.send", "deleteButton", "Delete everything", "Sign out", "Log out", "Pay now", "Add reaction", "Dictate"] {
            XCTAssertTrue(Safety.denied(s), s)
        }
        for s in ["Show details", "Messages", "Channels", "Home", "Open navigation", "General"] {
            XCTAssertFalse(Safety.denied(s), s)
        }
    }
    func testDecide() {
        XCTAssertEqual(Safety.decide(role: "button", label: "Show details", identifier: "", never: false).0, .tap)
        XCTAssertNil(Safety.decide(role: "switch", label: "Wi-Fi", identifier: "", never: false).0)
        XCTAssertNil(Safety.decide(role: "slider", label: "Volume", identifier: "", never: false).0)
        XCTAssertNil(Safety.decide(role: "link", label: "Website", identifier: "", never: false).0)
        XCTAssertNil(Safety.decide(role: "button", label: "Show", identifier: "x rl-never", never: false).0)
        XCTAssertNil(Safety.decide(role: "button", label: "Show", identifier: "", never: true).0)
        XCTAssertEqual(Safety.decide(role: "textField", label: "Message", identifier: "", never: false).0, .focus)
        XCTAssertNil(Safety.decide(role: "textField", label: "Message", identifier: "", never: false, focusFields: false).0)
        XCTAssertNil(Safety.decide(role: "button", label: "Show details", identifier: "", never: false, neverTap: ["Show details"]).0)
        XCTAssertEqual(Safety.decide(role: "button", label: "Send", identifier: "", never: false, onlyTap: ["Send"]).0, nil)
    }

    func testReacquisition() {
        let frame = RLRect(x: 0, y: 0, width: 40, height: 40)
        let button = RLNode(role: "button", identifier: "details", label: "Details", frame: frame)
        func tree(_ children: [RLNode], _ id: String = "") -> [Builder.Placed] {
            Builder.place(RLNode(role: "group", identifier: id, frame: frame, children: children),
                          geometry: RLGeometry(originX: 0, originY: 0, scale: 1, width: 40, height: 40))
        }
        XCTAssertEqual(Safety.resolve(button, in: tree([button])).0, .tap)
        XCTAssertEqual(Safety.resolve(button, in: tree([button, button])).1, "ambiguous control")
        XCTAssertNil(Safety.resolve(button, in: tree([button], "parent rl-never")).0)
        XCTAssertNil(Safety.resolve(button, in: tree([button]), neverTap: ["details"], onlyTap: ["Details"]).0)
        XCTAssertNil(Safety.decide(role: "button", label: "Show", identifier: "details rl-ignore=clipped-text",
                                   never: false, neverTap: ["details"]).0)
        var changed = button
        changed.label = "Send"
        XCTAssertNil(Safety.resolve(button, in: tree([changed])).0)
        changed = button
        changed.role = "switch"
        XCTAssertNil(Safety.resolve(button, in: tree([changed])).0)
        XCTAssertNil(Safety.resolve(changed, in: tree([changed]), onlyTap: ["Details"]).0)
    }

    func testRenderNames() {
        func name(_ simulated: Bool) -> String {
            RLNames.render(width: 390, height: 844, contentSize: "default", theme: "light", simulated: simulated)
        }
        XCTAssertNotEqual(name(true), name(false))
    }
}

final class HostSpecTests: XCTestCase {
    func testHostedThemeOverridesPhysicalWindow() {
        XCTAssertEqual(HostSpec(.iPhone14, theme: "light").effectiveTheme(window: "dark"), "light")
        XCTAssertEqual(HostSpec(.iPhone14, theme: "dark").effectiveTheme(window: "light"), "dark")
        XCTAssertEqual(HostSpec(.iPhone14).effectiveTheme(window: "dark"), "dark")
    }

    func testRoundTrip() {
        let s = HostSpec(.iPhone14, theme: "dark")
        let back = HostSpec(encoded: s.encoded)
        XCTAssertEqual(back, s)
        XCTAssertEqual(HostSpec.from(arguments: ["app", "-ResponsiveLintHost", s.encoded]), s)
        XCTAssertNil(HostSpec.from(arguments: ["app"]))
        let m = HostSpec.parseMarker(HostSpec.marker(width: 430, height: 932, scale: 0.87))!
        XCTAssertEqual(m.width, 430); XCTAssertEqual(m.scale, 0.87, accuracy: 0.0001)
        XCTAssertEqual(RLContentSize.launchArguments("accessibilityExtraLarge"), ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"])
        XCTAssertEqual(RLContentSize.launchArguments("default"), [])
    }
}

final class InAppCaptureTests: XCTestCase {
    func testMarkerIsRecognisedWithoutItsIdentifier() {
        XCTAssertTrue(HostSpec.isMarker(label: "w=320;h=568;s=1.0", identifier: HostSpec.markerIdentifier))
        XCTAssertTrue(HostSpec.isMarker(label: "w=320;h=568;s=1.0", identifier: ""), "a proxy element with no identifier")
        XCTAssertFalse(HostSpec.isMarker(label: "w=320;h=568;s=1.0", identifier: "composer"), "an app element that happens to read like one")
        XCTAssertFalse(HostSpec.isMarker(label: "Width 320", identifier: ""))
    }

    func testScrollClipKeepsOnlyVisibleRows() {
        let visible = RLRect(x: 0, y: 100, width: 390, height: 600) // bounds less a 100 pt pinned header
        XCTAssertTrue(HostSpec.keeps(frame: RLRect(x: 0, y: 300, width: 390, height: 44), clip: visible))
        XCTAssertFalse(HostSpec.keeps(frame: RLRect(x: 0, y: 2400, width: 390, height: 44), clip: visible), "a lazy row off screen")
        XCTAssertFalse(HostSpec.keeps(frame: RLRect(x: 0, y: 70, width: 390, height: 44), clip: visible), "mostly under the header")
        XCTAssertTrue(HostSpec.keeps(frame: RLRect(x: 0, y: 80, width: 390, height: 44), clip: visible), "more than half shown")
        XCTAssertTrue(HostSpec.keeps(frame: RLRect(x: 0, y: 2400, width: 390, height: 44), clip: nil), "no scroll view above")
    }
}

final class BuilderTests: XCTestCase {
    let g = RLGeometry(originX: 0, originY: 0, scale: 1, width: 200, height: 300)

    func testKeysAndMarkers() {
        let root = RLNode(role: "application", label: "App", frame: RLRect(x: 0, y: 0, width: 200, height: 300), children: [
            RLNode(role: "staticText", label: "Hello", frame: RLRect(x: 0, y: 0, width: 50, height: 20)),
            RLNode(role: "staticText", label: "Hello", frame: RLRect(x: 0, y: 30, width: 50, height: 20)),
            RLNode(role: "button", identifier: "composer.mic rl-ignore=icon-size-inconsistency", label: "Dictate", frame: RLRect(x: 0, y: 60, width: 44, height: 44)),
            RLNode(role: "other", frame: RLRect(x: 0, y: 120, width: 100, height: 100)),
            RLNode(role: "other", identifier: HostSpec.markerIdentifier, label: "w=1;h=1;s=1", frame: RLRect(x: 0, y: 0, width: 1, height: 1)),
        ])
        let p = Builder.place(root, geometry: g)
        XCTAssertEqual(p.map(\.key), ["app", "staticText(\"Hello\")", "staticText(\"Hello\")[2]", "#composer.mic", "app>other:nth-child(4)"])
        XCTAssertEqual(p[3].ignore, ["icon-size-inconsistency"])
        XCTAssertEqual(p[1].within, ["app"])
    }

    func testFillFromTreeAndPixels() {
        // px per pt 2. A two-line text, a low-contrast caption, a row of four glyph buttons (the last larger),
        // an image, and a label past the right edge.
        var buf = PixelBuffer(width: 400, height: 600, fill: RGB(hex: 0xffffff))
        drawLines(&buf, x: 20, y: 20, lines: 2, lineHeight: 40, inkHeight: 28, glyphs: 14, color: RGB(hex: 0x000000))
        drawLines(&buf, x: 20, y: 120, lines: 1, lineHeight: 40, inkHeight: 24, glyphs: 10, color: RGB(hex: 0xcccccc))
        for (i, size) in [28, 28, 28, 44].enumerated() {
            let x0 = 20 + i * 100 / 1, cx = x0 + 44, cy = 244
            buf.fill(PixelRect(x0: cx - size / 2, y0: cy - size / 2, x1: cx + size / 2, y1: cy + size / 2), RGB(hex: 0x222222))
            buf.fill(PixelRect(x0: cx - size / 2 + 4, y0: cy - size / 2 + 4, x1: cx + size / 2 - 4, y1: cy + size / 2 - 4), RGB(hex: 0xffffff))
        }
        let buttons = ["number", "at", "plus", "mic"].enumerated().map { i, n in
            RLNode(role: "button", label: n, frame: RLRect(x: 10 + Double(i) * 50, y: 100, width: 44, height: 44))
        }
        let root = RLNode(role: "application", label: "App", frame: RLRect(x: 0, y: 0, width: 200, height: 300), children: [
            RLNode(role: "staticText", label: "Plan the week and review your goals", frame: RLRect(x: 8, y: 8, width: 180, height: 40)),
            RLNode(role: "staticText", label: "Last synced", frame: RLRect(x: 8, y: 58, width: 120, height: 16)),
            RLNode(role: "image", identifier: "info.circle", label: "Info", frame: RLRect(x: 150, y: 58, width: 16, height: 16)),
            RLNode(role: "staticText", label: "Too wide", frame: RLRect(x: 120, y: 200, width: 120, height: 20)),
        ] + buttons)
        var snap = RLSnapshot(screen: "S", state: RLState(id: "S/start", label: "S · start"), width: 200, height: 300, contentSize: "default", theme: "light",
                              density: 2, device: RLDevice(name: "test", kind: "phone"), host: RLHostInfo(device: "test", scale: nil, simulated: false), safeArea: .zero)
        Builder.fill(&snap, root: root, geometry: g, pixels: buf, pxPerPt: 2, keyboard: nil,
                     audit: [RLAuditInput(type: "textClipped", frame: RLRect(x: 8, y: 58, width: 120, height: 16), label: "Last synced", detail: "Text clipped")])
        let body = snap.texts.first { $0.text.hasPrefix("Plan") }!
        XCTAssertEqual(body.rects.count, 2, "two lines from the render")
        let caption = snap.texts.first { $0.text == "Last synced" }!
        XCTAssertEqual(caption.contrast!.ratio, Contrast.ratio(RGB(hex: 0xcccccc), RGB(hex: 0xffffff)), accuracy: 0.000001)
        XCTAssertEqual(snap.icons.count, 5, snap.icons.map(\.key).joined(separator: ", "))
        let mic = snap.icons.first { $0.text == "mic" }!
        XCTAssertEqual(mic.boxKind, "ink")
        XCTAssertEqual(mic.box.width, 22, accuracy: 0.6)
        XCTAssertEqual(mic.name, nil)
        XCTAssertEqual(snap.icons.first { $0.text == "number" }!.box.width, 14, accuracy: 0.6)
        XCTAssertEqual(snap.overflow?.culprits.first?.key, "staticText(\"Too wide\")")
        XCTAssertEqual(snap.clips.first?.key, "staticText(\"Last synced\")")
        XCTAssertTrue(snap.clips.first!.cut)
        XCTAssertEqual(snap.controls.count, 4)
        let json = String(data: try! snap.json(), encoding: .utf8)!
        XCTAssertTrue(json.contains("\"format\":\"responsivelint-snapshot\\/1\"") || json.contains("\"format\":\"responsivelint-snapshot/1\""))
    }

    func testOverflowIgnoreOnParent() {
        let child = RLNode(role: "staticText", label: "Wide", frame: RLRect(x: 120, y: 80, width: 120, height: 20))
        let root = RLNode(role: "group", identifier: "card rl-ignore=page-overflow", frame: child.frame, children: [child])
        var snap = blankSnap()
        Builder.fill(&snap, root: root, geometry: g, pixels: nil, pxPerPt: 2, keyboard: nil, audit: [])
        XCTAssertNil(snap.overflow)
    }

    private func blankSnap() -> RLSnapshot {
        RLSnapshot(screen: "S", state: RLState(id: "S/start", label: "S · start"), width: 200, height: 300, contentSize: "default", theme: "light",
                   density: 2, device: RLDevice(name: "test", kind: "phone"), host: RLHostInfo(device: "test", scale: nil, simulated: false), safeArea: .zero)
    }

    func testImageIconsAndPlatedGlyphsUseTheirInk() {
        // An image in a 24 pt frame drawing a 14 pt glyph, and a button whose 20 pt glyph sits on a filled 40 pt plate.
        var buf = PixelBuffer(width: 400, height: 600, fill: RGB(hex: 0xffffff))
        buf.fill(PixelRect(x0: 20 + 10, y0: 20 + 10, x1: 20 + 38, y1: 20 + 38), RGB(hex: 0x333333))   // 14 pt square glyph in a 24 pt image
        buf.fill(PixelRect(x0: 200, y0: 200, x1: 280, y1: 280), RGB(hex: 0x3366cc))                   // 40 pt tinted plate
        buf.fill(PixelRect(x0: 220, y0: 220, x1: 260, y1: 260), RGB(hex: 0xffffff))                   // 20 pt glyph on it
        buf.fill(PixelRect(x0: 226, y0: 226, x1: 254, y1: 254), RGB(hex: 0x3366cc))
        let root = RLNode(role: "application", label: "App", frame: RLRect(x: 0, y: 0, width: 200, height: 300), children: [
            RLNode(role: "image", identifier: "star", label: "Star", frame: RLRect(x: 10, y: 10, width: 24, height: 24)),
            RLNode(role: "button", identifier: "plus", label: "", frame: RLRect(x: 98, y: 98, width: 44, height: 44)),
        ])
        var snap = blankSnap()
        Builder.fill(&snap, root: root, geometry: g, pixels: buf, pxPerPt: 2, keyboard: nil, audit: [])
        let star = snap.icons.first { $0.text == "Star" }!
        XCTAssertEqual(star.boxKind, "ink")
        XCTAssertEqual(star.box.width, 14, accuracy: 0.6)
        let plus = snap.icons.first { $0.key == "#plus" }!
        XCTAssertEqual(plus.box.width, 20, accuracy: 1.1, "the glyph, not the 40 pt plate")
        // A filled symbol (solid 20 pt disc with a cut-out) in a 44 pt button keeps its own size.
        var solid = PixelBuffer(width: 400, height: 600, fill: RGB(hex: 0xffffff))
        solid.fill(PixelRect(x0: 220, y0: 220, x1: 260, y1: 260), RGB(hex: 0x3366cc))
        solid.fill(PixelRect(x0: 236, y0: 236, x1: 244, y1: 244), RGB(hex: 0xffffff))
        var snap2 = blankSnap()
        Builder.fill(&snap2, root: root, geometry: g, pixels: solid, pxPerPt: 2, keyboard: nil, audit: [])
        XCTAssertEqual(snap2.icons.first { $0.key == "#plus" }!.box.width, 20, accuracy: 1.1, "a filled glyph is not a plate")
    }

    func testAButtonsHitAreaOverlappingTextDoesNotCutIt() {
        // A 48 pt back button (glyph at 20–26 pt) whose hit area reaches 12 pt into the title beside it.
        var buf = PixelBuffer(width: 400, height: 600, fill: RGB(hex: 0xffffff))
        buf.fill(PixelRect(x0: 40, y0: 30, x1: 52, y1: 66), RGB(hex: 0x000000))           // the chevron, 6 × 18 pt
        drawLines(&buf, x: 72, y: 34, lines: 1, lineHeight: 40, inkHeight: 26, glyphs: 12, color: RGB(hex: 0x000000))
        let root = RLNode(role: "application", label: "App", frame: RLRect(x: 0, y: 0, width: 200, height: 300), children: [
            RLNode(role: "button", label: "Back", frame: RLRect(x: 0, y: 0, width: 48, height: 48)),
            RLNode(role: "staticText", label: "Moonlit Garden", frame: RLRect(x: 36, y: 14, width: 150, height: 22)),
        ])
        var snap = blankSnap()
        Builder.fill(&snap, root: root, geometry: g, pixels: buf, pxPerPt: 2, keyboard: nil, audit: [])
        let title = snap.texts.first { $0.text == "Moonlit Garden" }!
        XCTAssertEqual(title.rects.first!.left, 36, accuracy: 0.6, "the title's ink starts where it is drawn, under the button's hit area")
    }

    func testCardControlsDrawNoText() {
        // A tile SwiftUI combines into one label ("Garden, …") over a tall frame is a card, not a label; a short button is.
        let root = RLNode(role: "application", label: "App", frame: RLRect(x: 0, y: 0, width: 200, height: 300), children: [
            RLNode(role: "button", label: "Garden, Three seedlings", frame: RLRect(x: 8, y: 8, width: 184, height: 120)),
            RLNode(role: "button", label: "Save changes", frame: RLRect(x: 8, y: 140, width: 120, height: 44)),
        ])
        var snap = blankSnap()
        Builder.fill(&snap, root: root, geometry: g, pixels: nil, pxPerPt: 2, keyboard: nil, audit: [])
        XCTAssertFalse(snap.texts.contains { $0.text.hasPrefix("Garden,") })
        XCTAssertTrue(snap.texts.contains { $0.text == "Save changes" })
        XCTAssertEqual(snap.controls.count, 2, "both are still controls")
    }

    func testHostedGeometry() {
        // A 430 pt window drawn at scale 0.5 from (10, 50): logical rects come back in the window's points.
        let h = RLGeometry(originX: 10, originY: 50, scale: 0.5, width: 430, height: 932)
        XCTAssertEqual(h.logical(RLRect(x: 10, y: 50, width: 215, height: 10)), RLRect(x: 0, y: 0, width: 430, height: 20))
        XCTAssertEqual(h.pixels(RLRect(x: 0, y: 0, width: 430, height: 20), pxPerPt: 2), PixelRect(x0: 20, y0: 100, x1: 450, y1: 120))
    }

    func testAttachmentNames() {
        XCTAssertEqual(RLNames.attachment(screen: "Planted", state: "tap Show details", file: "w320-h568-default-light.json"),
                       "rl__Planted__tap-Show-details__w320-h568-default-light.json")
    }
}
