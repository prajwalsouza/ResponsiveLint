import XCTest
import ResponsiveLintIOS
import ResponsiveLintCore

/// Sweeps the fixture's planted and clean screens on a device. The snapshots are attached to the result bundle;
/// `npx responsivelint ios <result>.xcresult` reports on them, and test/ios.test.js checks that each planted
/// rule fires and the clean screen stays clean.
@MainActor final class FixtureSweep: XCTestCase {
    /// The fixture's spacing tokens.
    let scale: [Double] = [0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]

    private func sweepOptions() -> ResponsiveLint.Sweep {
        var s = ResponsiveLint.Sweep()
        s.spacingScale = scale
        if let only = ProcessInfo.processInfo.environment["RL_SIZES"], only == "device" { s.sizes = [] }
        return s
    }

    private func sweep(_ fixture: String, screen: String) {
        let app = XCUIApplication()
        // Clear the record of dangerous taps once, then sweep without clearing it.
        app.launchEnvironment = ["RL_FIXTURE": fixture, "RL_FIXTURE_RESET": "1"]
        app.launch()
        app.terminate()
        app.launchEnvironment = ["RL_FIXTURE": fixture]
        let run = ResponsiveLint.sweep(app, screen: screen, sweep: sweepOptions(), in: self)
        XCTAssertGreaterThan(run.renders, 0)
        XCTAssertTrue(run.hosted || ProcessInfo.processInfo.environment["RL_SIZES"] == "device", "the fixture links ResponsiveLintHost, so simulated sizes must run: \(run.skipped)")
        XCTAssertTrue(run.states.contains { $0.contains("tap Show details") }, "discovery finds the details state: \(run.states)")
        XCTAssertFalse(run.states.contains { $0.contains("Send") || $0.contains("Delete") || $0.contains("Post") }, "never taps what changes data: \(run.states)")
        // Proof from the app itself: nothing recorded a tap on Send, Post or Delete everything.
        app.launch()
        XCTAssertFalse(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Danger was tapped'")).firstMatch.exists)
        app.terminate()
    }

    func testInheritedEnvironment() {
        let app = XCUIApplication()
        for theme in ["light", "dark"] {
            app.launchEnvironment = ["RL_FIXTURE": "environment", "RL_HOST": HostSpec(.iPhone14, theme: theme).encoded]
            app.launch()
            XCTAssertTrue(app.staticTexts["environment-probe"].waitForExistence(timeout: 5))
            XCTAssertEqual(app.staticTexts["environment-probe"].label, "Inherited settings " + theme)
            app.terminate()
        }
    }

    func testPlanted() { sweep("planted", screen: "Planted") }
    func testClean() { sweep("clean", screen: "Clean") }
}
