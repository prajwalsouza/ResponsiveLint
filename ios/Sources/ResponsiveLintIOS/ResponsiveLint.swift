#if os(iOS) && canImport(XCTest)
import XCTest
import UIKit
import ResponsiveLintCore

/// ResponsiveLint for iPhone and iPad. Call it from a UI test on a device:
///
/// ```swift
/// @MainActor final class LayoutLint: XCTestCase {
///     func testHome() {
///         ResponsiveLint.sweep(XCUIApplication(), screen: "Home", in: self)
///     }
/// }
/// ```
///
/// It launches the app once per render: the device's own size, then each simulated size in `Sweep.sizes` (when the
/// app links ResponsiveLintHost), at each Dynamic Type size in `Sweep.contentSizes`. From the start state it finds
/// more states by tapping read-only controls one at a time (see `Safety`), and replays each at every size. Each
/// render is attached to the test as JSON and PNG; `npx responsivelint ios <result>.xcresult` reports on them.
@MainActor
public enum ResponsiveLint {
    public struct Sweep {
        /// Simulated windows (needs ResponsiveLintHost in the app). Without the host only the device's own size runs.
        public var sizes: [RLSize] = RLSize.standard
        /// Also check the device's own size, without the host.
        public var includeDeviceSize = true
        /// Dynamic Type sizes, by UIContentSizeCategory name. The first is the baseline; others are larger-text variants.
        public var contentSizes: [String] = ["default", "accessibilityExtraLarge"]
        /// Light and dark for simulated sizes (the host overrides the appearance); the device size uses the system's.
        public var themes: [String] = ["light"]
        /// Find states by tapping read-only controls.
        public var explore = true
        public var maxStates = 6
        /// Focus text fields (one tap, no typing) to check the keyboard. Device size only.
        public var focusFields = true
        /// Labels or identifiers never to tap, or the only ones to tap.
        public var neverTap: [String] = []
        public var onlyTap: [String]? = nil
        /// Seconds to wait after a launch or a tap before reading.
        public var settle: TimeInterval = 1.5
        public var launchTimeout: TimeInterval = 20
        /// Ask the system accessibility audit which texts are clipped.
        public var audit = true
        /// The spacing tokens the app declares (pt). Nil: the report uses the built-in scale and reports gaps as notes.
        public var spacingScale: [Double]? = nil
        public var minTapTarget: Double? = nil
        public init() {}
    }

    /// What ran, for the test's own log and assertions.
    public struct Run {
        public var renders = 0
        public var states: [String] = []
        public var skipped: [String] = []
        public var hosted = false
    }

    struct Target {
        var node: RLNode, action: Safety.Action
        var role: String { node.role }
        var label: String { node.label }
        var identifier: String { node.identifier }
        var name: String { action == .focus ? "focus \(label.isEmpty ? identifier : label)" : "tap \(label.isEmpty ? identifier : label)" }
    }

    struct Found { var state: RLState; var target: Target }

    /// Sweep one screen. `prepare` runs after every launch (dismiss onboarding, open the screen); keep it read-only.
    @discardableResult
    public static func sweep(_ app: XCUIApplication, screen: String, sweep: Sweep = Sweep(), in test: XCTestCase,
                             prepare: ((XCUIApplication) -> Void)? = nil) -> Run {
        var run = Run()
        let baseArgs = app.launchArguments, baseEnv = app.launchEnvironment
        let system = UITraitCollection.current.userInterfaceStyle == .dark ? "dark" : "light"
        let start = RLState(id: "\(RLNames.slug(screen))/start", label: "\(screen) · start")

        func launch(_ size: RLSize?, _ contentSize: String, _ theme: String) {
            var args = baseArgs + RLContentSize.launchArguments(contentSize)
            if let size { args += [HostSpec.argument, HostSpec(size, theme: theme).encoded] }
            app.launchArguments = args
            app.launchEnvironment = baseEnv
            app.launch()
            _ = app.wait(for: .runningForeground, timeout: sweep.launchTimeout)
            prepare?(app)
            Thread.sleep(forTimeInterval: sweep.settle)
        }

        func attach(_ r: Collector.Result) {
            var s = r.snapshot
            let file = RLNames.render(width: s.width, height: s.height, contentSize: s.contentSize, theme: s.theme, simulated: s.host.simulated)
            let stateSlug = String(s.state.id.split(separator: "/").last ?? "start")
            if let png = r.png {
                s.screenshot = file + ".png"
                let a = XCTAttachment(data: png, uniformTypeIdentifier: "public.png")
                a.name = RLNames.attachment(screen: screen, state: stateSlug, file: file + ".png")
                a.lifetime = .keepAlways
                test.add(a)
            }
            if let json = try? s.json() {
                let a = XCTAttachment(data: json, uniformTypeIdentifier: "public.json")
                a.name = RLNames.attachment(screen: screen, state: stateSlug, file: file + ".json")
                a.lifetime = .keepAlways
                test.add(a)
                run.renders += 1
            }
        }

        func capture(_ state: RLState, _ size: RLSize?, _ contentSize: String, _ theme: String) -> Collector.Result? {
            do {
                let r = try Collector.capture(app, screen: screen, state: state, size: size, contentSize: contentSize, theme: theme, sweep: sweep)
                if size == nil || r.hosted { attach(r) } // without the host, a simulated size would only repeat the device size
                return r
            }
            catch { run.skipped.append("\(state.label) at \(size?.name ?? "device size"): \(error.localizedDescription)"); return nil }
        }

        func resolve(_ node: RLNode, _ tree: [Builder.Placed]) -> (Safety.Action?, String) {
            Safety.resolve(node, in: tree, neverTap: sweep.neverTap, onlyTap: sweep.onlyTap, focusFields: sweep.focusFields)
        }

        func perform(_ t: Target) -> Bool {
            let query = app.descendants(matching: Collector.elementType(t.role))
                .matching(NSPredicate(format: "identifier == %@ AND label == %@", t.identifier, t.label))
            guard query.count == 1 else {
                run.skipped.append("\(t.name): ambiguous or missing control")
                return false
            }
            let el = query.element
            guard el.isEnabled, el.isHittable, let tree = try? Collector.tree(app) else {
                run.skipped.append("\(t.name): control not reachable")
                return false
            }
            let placed = Builder.place(tree.root, geometry: RLGeometry(originX: 0, originY: 0, scale: 1,
                                                                      width: tree.root.frame.width, height: tree.root.frame.height))
            let (action, reason) = resolve(t.node, placed)
            guard action == t.action else { run.skipped.append("\(t.name): \(reason)"); return false }
            guard app.state == .runningForeground, query.count == 1 else {
                run.skipped.append("\(t.name): ambiguous control or app changed")
                return false
            }
            el.tap()
            Thread.sleep(forTimeInterval: sweep.settle)
            guard app.state == .runningForeground else {
                run.skipped.append("\(t.name): left the app")
                return false
            }
            return true
        }

        // 1. The device's own size, default Dynamic Type: the start state, then discovery.
        let base = sweep.contentSizes.first ?? "default"
        launch(nil, base, system)
        guard let first = capture(start, nil, base, system) else { return run }
        run.states.append(start.label)
        var found: [Found] = []
        if sweep.explore {
            let placed = Builder.place((try? Collector.tree(app).root) ?? RLNode(role: "application", frame: RLRect(x: 0, y: 0, width: 1, height: 1)),
                                       geometry: RLGeometry(originX: 0, originY: 0, scale: 1, width: first.snapshot.width, height: first.snapshot.height))
            let signature = Set(placed.map(\.key))
            var targets: [Target] = []
            for p in placed {
                guard Safety.tapRoles.contains(p.node.role) || Safety.focusRoles.contains(p.node.role),
                      p.rect.top >= 0, p.rect.bottom <= first.snapshot.height, p.rect.width > 0 else { continue }
                let (action, reason) = resolve(p.node, placed)
                guard let action else {
                    if reason == "ambiguous control" { run.skipped.append("\(p.node.label): \(reason)") }
                    continue
                }
                targets.append(Target(node: p.node, action: action))
            }
            let rank = ["tab": 0, "button": 1, "segment": 1, "cell": 2]
            targets.sort { ($0.action == .focus ? 9 : rank[$0.role] ?? 5) < ($1.action == .focus ? 9 : rank[$1.role] ?? 5) }
            var signatures: [Set<String>] = [signature]
            for t in targets where found.count < sweep.maxStates {
                launch(nil, base, system)
                guard perform(t) else { continue }
                guard let tree = try? Collector.tree(app) else { continue }
                let sig = Set(Builder.place(tree.root, geometry: RLGeometry(originX: 0, originY: 0, scale: 1, width: first.snapshot.width, height: first.snapshot.height)).map(\.key))
                let changed = t.action == .focus ? tree.keyboard != nil : !signatures.contains(sig)
                guard changed else { run.skipped.append("\(t.name): nothing new"); continue }
                signatures.append(sig)
                let state = RLState(id: "\(RLNames.slug(screen))/\(RLNames.slug(t.name))", label: "\(screen) · \(t.name)")
                if capture(state, nil, base, system) != nil { found.append(Found(state: state, target: t)); run.states.append(state.label) }
            }
        }

        // 2. Every other render: device size at the other Dynamic Type sizes, then each simulated size.
        func renderAll(_ size: RLSize?, _ contentSize: String, _ theme: String) -> Bool {
            launch(size, contentSize, theme)
            guard let r = capture(start, size, contentSize, theme) else { return true }
            if size != nil && !r.hosted { return false }
            for f in found where size == nil || f.target.action == .tap {
                launch(size, contentSize, theme)
                if perform(f.target) { _ = capture(f.state, size, contentSize, theme) }
            }
            return true
        }
        if sweep.includeDeviceSize {
            for cs in sweep.contentSizes.dropFirst() { _ = renderAll(nil, cs, system) }
        }
        var hosted = true
        sizes: for size in sweep.sizes {
            for cs in sweep.contentSizes {
                for theme in sweep.themes {
                    if !renderAll(size, cs, theme) {
                        hosted = false
                        run.skipped.append("Simulated sizes: the app does not show the ResponsiveLintHost marker. Add .responsiveLintHost() to the root view (Debug).")
                        break sizes
                    }
                }
            }
        }
        run.hosted = hosted && !sweep.sizes.isEmpty
        app.launchArguments = baseArgs
        app.launchEnvironment = baseEnv
        for s in run.skipped { print("ResponsiveLint: skipped \(s)") }
        print("ResponsiveLint: \(run.renders) renders of \(run.states.count) states\(run.hosted ? "" : " (device size only)")")
        return run
    }
}
#endif
