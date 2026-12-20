import XCTest
@testable import ResponsiveLintCore

/// The planted fixture screen as the collector would see it: an accessibility tree and a 2x render at five widths,
/// turned into snapshots by the same Builder the device collector uses. With RL_WRITE_FIXTURE=<dir> the JSON is
/// written there (fixtures/ios/synthetic in the repository), and test/ios.test.js runs the JS rules on it, so the
/// Swift output and the JS engine are checked together.
final class SyntheticFixtureTests: XCTestCase {
    static let widths: [(Double, Double)] = [(320, 568), (375, 667), (390, 844), (430, 932), (768, 1024)]
    let ink = RGB(hex: 0x1a1a1a)

    /// Glyph-like blocks for a line of text, in points (drawn at 2 px a point).
    func text(_ b: inout PixelBuffer, x: Double, y: Double, width: Double, lines: Int, color: RGB) {
        for l in 0..<lines {
            var gx = x
            while gx + 6 <= x + width {
                b.fill(PixelRect(x0: Int(gx * 2), y0: Int((y + Double(l) * 22 + 4) * 2), x1: Int((gx + 6) * 2), y1: Int((y + Double(l) * 22 + 17) * 2)), color)
                gx += 9
            }
        }
    }

    /// An outlined square glyph of `size` points with a `stroke` point outline, centred at (cx, cy).
    func glyph(_ b: inout PixelBuffer, cx: Double, cy: Double, size: Double, stroke: Double) {
        let o = PixelRect(x0: Int((cx - size / 2) * 2), y0: Int((cy - size / 2) * 2), x1: Int((cx + size / 2) * 2), y1: Int((cy + size / 2) * 2))
        b.fill(o, ink)
        let s = Int(stroke * 2)
        b.fill(PixelRect(x0: o.x0 + s, y0: o.y0 + s, x1: o.x1 - s, y1: o.y1 - s), RGB(hex: 0xffffff))
    }

    func render(width w: Double, height h: Double) -> RLSnapshot {
        var b = PixelBuffer(width: Int(w * 2), height: Int(h * 2), fill: RGB(hex: 0xffffff))
        var kids: [RLNode] = []
        // 1. The composer row: #, @, + and a bigger, bolder microphone.
        for (i, (name, size, stroke)) in [("Channel", 20.0, 2.0), ("Mention", 20.0, 2.0), ("Attach", 20.0, 2.0), ("Dictate", 30.0, 3.0)].enumerated() {
            let x = 16 + Double(i) * 52
            glyph(&b, cx: x + 22, cy: 82, size: size, stroke: stroke)
            kids.append(RLNode(role: "button", label: name, frame: RLRect(x: x, y: 60, width: 44, height: 44)))
        }
        // 2. A 24 pt close button.
        glyph(&b, cx: w - 28, cy: 82, size: 10, stroke: 2)
        kids.append(RLNode(role: "button", label: "Dismiss tip", frame: RLRect(x: w - 40, y: 70, width: 24, height: 24)))
        // 3. "Offline" drawn in the status bar area.
        text(&b, x: 220, y: 0, width: 50, lines: 1, color: ink)
        kids.append(RLNode(role: "staticText", identifier: "fixture.offline rl-ignore=off-scale-spacing", label: "Offline", frame: RLRect(x: 220, y: 0, width: 50, height: 22)))
        // 4. An icon centred on a text block that wraps below 400 pt.
        let lines = w < 400 ? 2 : 1
        let blockH = Double(lines) * 22
        glyph(&b, cx: 26, cy: 120 + blockH / 2, size: 20, stroke: 2)
        kids.append(RLNode(role: "image", identifier: "fixture.info", label: "Info", frame: RLRect(x: 16, y: 120 + blockH / 2 - 10, width: 20, height: 20)))
        text(&b, x: 48, y: 120, width: min(w - 64, 560), lines: lines, color: ink)
        kids.append(RLNode(role: "staticText", label: "Your weekly summary is ready to read whenever you have a quiet moment today.", frame: RLRect(x: 48, y: 120, width: min(w - 64, 560), height: blockH)))
        // 5. 13 pt between two lines.
        let y5 = 120 + blockH + 16
        text(&b, x: 16, y: y5, width: 120, lines: 1, color: ink)
        text(&b, x: 16, y: y5 + 22 + 13, width: 120, lines: 1, color: ink)
        kids.append(RLNode(role: "staticText", label: "Spacing above", frame: RLRect(x: 16, y: y5, width: 120, height: 22)))
        kids.append(RLNode(role: "staticText", label: "Spacing below", frame: RLRect(x: 16, y: y5 + 35, width: 120, height: 22)))
        // 6. Light grey text.
        let y6 = y5 + 35 + 22 + 16
        text(&b, x: 16, y: y6, width: 200, lines: 1, color: RGB(hex: 0xcccccc))
        kids.append(RLNode(role: "staticText", label: "Last synced five minutes ago", frame: RLRect(x: 16, y: y6, width: 200, height: 22)))
        // 7. inconsistent-pair-gap: four icon → label rows; three use 12 pt, the last 20 pt.
        let y7 = y6 + 22 + 24
        for (i, (label, gap)) in [("Account", 12.0), ("Privacy", 12.0), ("Storage", 12.0), ("About", 20.0)].enumerated() {
            let y = y7 + Double(i) * 44
            glyph(&b, cx: 26, cy: y + 10, size: 20, stroke: 2)
            kids.append(RLNode(role: "image", identifier: "row.icon", label: label + " icon", frame: RLRect(x: 16, y: y, width: 20, height: 20)))
            text(&b, x: 36 + gap, y: y - 1, width: 60, lines: 1, color: ink)
            kids.append(RLNode(role: "staticText", label: label, frame: RLRect(x: 36 + gap, y: y, width: 60, height: 20)))
        }
        let root = RLNode(role: "application", label: "RL Fixture", frame: RLRect(x: 0, y: 0, width: w, height: h), children: kids)
        var snap = RLSnapshot(screen: "Planted", state: RLState(id: "Planted/start", label: "Planted · start"), width: w, height: h,
                              contentSize: "default", theme: "light", density: 1, device: RLDevice(name: "\(Int(w)) × \(Int(h))", kind: w >= 768 ? "pad" : "phone"),
                              host: RLHostInfo(device: "synthetic", scale: 1, simulated: true), safeArea: RLInsets(top: 20, left: 0, bottom: 0, right: 0))
        Builder.fill(&snap, root: root, geometry: RLGeometry(originX: 0, originY: 0, scale: 1, width: w, height: h), pixels: b, pxPerPt: 2,
                     keyboard: nil, audit: [], options: Builder.Options(spacingScale: [0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]))
        return snap
    }

    func testPlantedSnapshots() throws {
        for (w, h) in Self.widths {
            let s = render(width: w, height: h)
            let mic = try XCTUnwrap(s.icons.first { $0.text == "Dictate" })
            XCTAssertEqual(mic.box.width, 30, accuracy: 0.6)
            XCTAssertEqual(mic.stroke ?? 0, 3, accuracy: 0.5)
            XCTAssertEqual(s.icons.first { $0.text == "Channel" }!.stroke ?? 0, 2, accuracy: 0.4)
            XCTAssertEqual(s.texts.first { $0.text.hasPrefix("Your weekly") }!.rects.count, w < 400 ? 2 : 1)
            XCTAssertLessThan(s.texts.first { $0.text.hasPrefix("Last synced") }!.contrast!.ratio, 2)
            if let dir = ProcessInfo.processInfo.environment["RL_WRITE_FIXTURE"] {
                let folder = URL(fileURLWithPath: dir).appendingPathComponent("Planted/start")
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                try s.json().write(to: folder.appendingPathComponent(RLNames.render(width: w, height: h, contentSize: "default", theme: "light") + ".json"))
            }
        }
    }
}
