// Debug builds only. This file turns on the accessibility runtime through a private library and answers launch
// arguments, so none of it may reach a Release or App Store binary: in Release only an inert shim is compiled
// (test/ios.test.js checks the guards; ios/scripts/check-release.sh checks the built binary).
#if os(iOS) && DEBUG
import UIKit
import ResponsiveLintCore

/// In-app capture: the app reads its own accessibility tree and draws its own window, then writes one snapshot
/// and PNG to Library/Caches/responsivelint/. No UI-test runner is installed, so it works on a phone whose free
/// developer profile has no app slot left for a test runner. A script launches the app once per render with
///
///   -ResponsiveLintCapture "screen=Home;state=start;file=w320-h568-default-light;delay=6;focus=composer"
///
/// (plus -ResponsiveLintHost for a simulated size and -UIPreferredContentSizeCategoryName for Dynamic Type), or the
/// same values as environment variables RL_CAPTURE, RL_HOST and RL_CONTENT_SIZE (devicectl: DEVICECTL_CHILD_RL_…),
/// waits, and copies capture.json and capture.png off the device (devicectl device copy from). The app does
/// nothing else: it taps nothing, and `focus` only makes the named text field first responder (no typing) to
/// check the keyboard. Without the argument nothing runs.
///
/// Differences from the UI-test collector: no state discovery (the app opens the screen itself, for example from a
/// debug route), and no system accessibility audit, so clipped text is not reported.
public enum ResponsiveLintCapture {
    public static let argument = "-ResponsiveLintCapture"

    public struct Request: Sendable {
        public var screen = "screen", state = "start", file = "capture", delay = 6.0, focus: String?
        public var spacingScale: [Double]?, minTapTarget: Double?
        public init?(arguments: [String], environment: [String: String] = [:]) {
            let spec: String
            if let i = arguments.firstIndex(of: ResponsiveLintCapture.argument), i + 1 < arguments.count { spec = arguments[i + 1] }
            else if let e = environment["RL_CAPTURE"] { spec = e }
            else { return nil }
            for part in spec.split(separator: ";") {
                let kv = part.split(separator: "=", maxSplits: 1).map(String.init)
                guard kv.count == 2 else { continue }
                switch kv[0] {
                case "screen": screen = kv[1]
                case "state": state = kv[1]
                case "file": file = RLNames.slug(kv[1])
                case "delay": delay = Double(kv[1]) ?? delay
                case "focus": focus = kv[1]
                case "scale": spacingScale = kv[1].split(separator: ",").compactMap { Double($0) }
                case "tap": minTapTarget = Double(kv[1])
                default: break
                }
            }
        }
    }

    /// From the -ResponsiveLintCapture argument or the RL_CAPTURE environment variable (DEVICECTL_CHILD_RL_CAPTURE).
    public static var request: Request? { Request(arguments: ProcessInfo.processInfo.arguments, environment: ProcessInfo.processInfo.environment) }

    nonisolated(unsafe) private static var keyboard: CGRect?
    nonisolated(unsafe) private static var started = false

    /// Runs the capture once, if the launch asked for it. `.responsiveLintHost()` calls this; UIKit apps call it
    /// after setting the root view controller.
    @MainActor public static func runIfRequested() {
        guard let req = request, !started else { return }
        started = true
        // SwiftUI builds its accessibility tree only for an assistive client. Turn on the
        // accessibility runtime for this process (Debug-only tool), as XCTest does, so the
        // hosting views expose their elements to the in-app reader.
        enableAccessibilityRuntime()
        // Remove the last capture first, so a copy taken too early cannot pick up an old render.
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("responsivelint")
        for f in ["capture.json", "capture.png", "capture.done"] { try? FileManager.default.removeItem(at: dir.appendingPathComponent(f)) }
        NotificationCenter.default.addObserver(forName: UIResponder.keyboardWillChangeFrameNotification, object: nil, queue: .main) { n in
            keyboard = (n.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
        }
        NotificationCenter.default.addObserver(forName: UIResponder.keyboardWillHideNotification, object: nil, queue: .main) { _ in keyboard = nil }
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(req.delay))
            let appearance = ProcessInfo.processInfo.environment["RL_THEME"]
            if appearance == "light" || appearance == "dark" {
                keyWindow()?.overrideUserInterfaceStyle = appearance == "dark" ? .dark : .light
                try? await Task.sleep(for: .milliseconds(150))
            }
            if let f = req.focus, let window = keyWindow(), let field = findField(f, in: window) {
                field.becomeFirstResponder()
                try? await Task.sleep(for: .seconds(1.5))
            }
            write(req)
        }
    }

    @MainActor static func enableAccessibilityRuntime() {
        guard let lib = dlopen("/usr/lib/libAccessibility.dylib", RTLD_NOW) else { return }
        typealias SetFlag = @convention(c) (Bool) -> Void
        for name in ["_AXSSetAutomationEnabled", "_AXSApplicationAccessibilitySetEnabled"] {
            if let sym = dlsym(lib, name) { unsafeBitCast(sym, to: SetFlag.self)(true) }
        }
    }

    @MainActor static func keyWindow() -> UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first?.windows.first
    }

    @MainActor static func findField(_ name: String, in v: UIView) -> UIView? {
        if v is UITextField || (v as? UITextView)?.isEditable == true {
            let id = v.accessibilityIdentifier ?? ""
            let ph = (v as? UITextField)?.placeholder ?? ""
            if id == name || id.hasPrefix(name + " ") || ph == name || v.accessibilityLabel == name || name == "*" { return v }
        }
        for s in v.subviews { if let f = findField(name, in: s) { return f } }
        return nil
    }

    // MARK: tree

    static func rect(_ r: CGRect) -> RLRect { RLRect(x: Double(r.minX), y: Double(r.minY), width: Double(r.width), height: Double(r.height)) }

    @MainActor static func role(_ o: NSObject) -> String {
        if o is UISearchTextField { return "searchField" }
        if let t = o as? UITextField { return t.isSecureTextEntry ? "secureTextField" : "textField" }
        if let t = o as? UITextView { return t.isEditable ? "textView" : "staticText" }
        if o is UISwitch { return "switch" }
        if o is UISlider { return "slider" }
        if o is UIStepper { return "stepper" }
        let t = o.accessibilityTraits
        if t.contains(.keyboardKey) { return "key" }
        if t.contains(.searchField) { return "searchField" }
        if t.contains(.toggleButton) { return "switch" }
        if t.contains(.adjustable) { return "slider" }
        if t.contains(.link) { return "link" }
        if t.contains(.tabBar) { return "tabBar" }
        if t.contains(.button) { return "button" }
        if t.contains(.image) { return "image" }
        if t.contains(.staticText) || t.contains(.header) { return "staticText" }
        if o is UILabel { return "staticText" }
        if o is UIImageView { return "image" }
        return (o.accessibilityLabel ?? "").isEmpty ? "other" : "staticText"
    }

    @MainActor static func containerRole(_ v: NSObject) -> String {
        if v is UITableViewCell || v is UICollectionViewCell { return "cell" }
        if v is UITableView { return "table" }
        if v is UICollectionView { return "collectionView" }
        if v is UIScrollView { return "scrollView" }
        return "other"
    }

    @MainActor static func elementChildren(_ o: NSObject) -> [NSObject]? {
        if let els = o.accessibilityElements as? [NSObject], !els.isEmpty { return els }
        let n = o.accessibilityElementCount()
        if n > 0, n != NSNotFound { return (0..<n).compactMap { o.accessibilityElement(at: $0) as? NSObject } }
        return nil
    }

    /// SwiftUI's accessibility elements answer accessibilityIdentifier without conforming to
    /// UIAccessibilityIdentification, so `rl-ignore=` and `rl-never` in .accessibilityIdentifier were lost: ask
    /// the selector when the protocol cast finds nothing.
    @MainActor static func identifier(_ o: NSObject) -> String {
        if let i = (o as? UIAccessibilityIdentification)?.accessibilityIdentifier, !i.isEmpty { return i }
        let sel = NSSelectorFromString("accessibilityIdentifier")
        guard o.responds(to: sel), let v = o.perform(sel)?.takeUnretainedValue() as? String else { return "" }
        return v
    }

    @MainActor static func node(_ o: NSObject, depth: Int, marker: inout (RLRect, Double, Double, Double)?,
                                clip: CGRect = .infinite) -> RLNode? {
        guard depth < 80 else { return nil }
        // Inside a scroll view only what shows between its insets (bars, safeAreaInset headers and
        // composers) is on screen. Lazy stacks also keep off-screen rows with stale frames.
        var clip = clip
        if let s = o as? UIScrollView, s.window != nil {
            clip = clip.intersection(s.convert(s.bounds, to: nil).inset(by: s.adjustedContentInset))
        }
        // A UIWindow's own `window` is nil; every other view must be in one.
        if let v = o as? UIView, v.isHidden || v.alpha < 0.01 || (v.window == nil && !(v is UIWindow)) { return nil }
        if o.accessibilityElementsHidden { return nil }
        let ident = identifier(o)
        let frame = rect(o.accessibilityFrame)
        // The host's marker: with the accessibility runtime on it can come back through a proxy element
        // without its identifier, so recognise it by its label too, and never report it as text.
        if HostSpec.isMarker(label: o.accessibilityLabel ?? "", identifier: ident), let m = HostSpec.parseMarker(o.accessibilityLabel ?? "") {
            if marker == nil { marker = (frame, m.width, m.height, m.scale) }
            return nil
        }
        if o.isAccessibilityElement {
            if !HostSpec.keeps(frame: rect(o.accessibilityFrame), clip: clip.isInfinite ? nil : rect(clip)) { return nil }
            let r = role(o)
            if r == "key" { return nil }
            let enabled = !o.accessibilityTraits.contains(.notEnabled)
            let focused = (o as? UIResponder)?.isFirstResponder ?? false
            let placeholder = (o as? UITextField)?.placeholder ?? ""
            var value = o.accessibilityValue ?? ""
            if r == "textField" || r == "searchField" || r == "secureTextField" { value = "" }   // never record what was typed
            return RLNode(role: r, identifier: ident, label: o.accessibilityLabel ?? "", value: value, placeholder: placeholder,
                          frame: frame, enabled: enabled, focused: focused)
        }
        var kids: [NSObject] = []
        if let els = elementChildren(o) { kids = els }
        else if let v = o as? UIView { kids = v.subviews }
        let children = kids.compactMap { node($0, depth: depth + 1, marker: &marker, clip: clip) }
        if children.isEmpty { return nil }
        var f = frame
        if f.isEmpty, let v = o as? UIView { f = rect(v.convert(v.bounds, to: nil)) }
        return RLNode(role: containerRole(o), identifier: ident, label: "", frame: f, children: children)
    }

    // MARK: pixels

    @MainActor static func pixels(_ window: UIWindow) -> (PixelBuffer, Double, CGImage)? {
        let format = UIGraphicsImageRendererFormat()
        format.scale = window.screen.scale
        let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
            _ = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        guard let cg = image.cgImage else { return nil }
        let w = cg.width, h = cg.height
        var data = [UInt8](repeating: 0, count: w * h * 4)
        let ok: Bool = data.withUnsafeMutableBytes { raw in
            guard let ctx = CGContext(data: raw.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        guard ok else { return nil }
        return (PixelBuffer(width: w, height: h, data: data), Double(w) / Double(window.bounds.width), cg)
    }

    static func png(_ cg: CGImage, geometry g: RLGeometry, pxPerPt: Double) -> Data? {
        let crop = CGRect(x: g.originX * pxPerPt, y: g.originY * pxPerPt, width: g.width * g.scale * pxPerPt, height: g.height * g.scale * pxPerPt).integral
        guard let part = cg.cropping(to: crop) else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let size = CGSize(width: g.width, height: g.height)
        return UIGraphicsImageRenderer(size: size, format: format).pngData { _ in UIImage(cgImage: part).draw(in: CGRect(origin: .zero, size: size)) }
    }

    static func contentSizeName(_ c: UIContentSizeCategory) -> String {
        if c == .large { return "default" }
        let raw = c.rawValue.replacingOccurrences(of: "UICTContentSizeCategory", with: "")
        return RLContentSize.names.first { $0.value == raw }?.key ?? raw
    }

    // MARK: write

    @MainActor static func write(_ req: Request) {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("responsivelint")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let done = dir.appendingPathComponent("capture.done")
        try? FileManager.default.removeItem(at: done)
        guard let window = keyWindow() else { return }
        var marker: (RLRect, Double, Double, Double)?
        // Find the marker from the view tree first, so the geometry is right whatever the element tree does.
        func findMarker(_ v: UIView) -> UIView? {
            if v.accessibilityIdentifier == HostSpec.markerIdentifier { return v }
            for sub in v.subviews { if let m = findMarker(sub) { return m } }
            return nil
        }
        if let m = findMarker(window), let spec = HostSpec.parseMarker(m.accessibilityLabel ?? "") {
            marker = (rect(m.convert(m.bounds, to: nil)), spec.width, spec.height, spec.scale)
        }
        let root = node(window, depth: 0, marker: &marker) ?? RLNode(role: "application", frame: rect(window.bounds))
        let spec = ResponsiveLintHost.spec
        let g: RLGeometry
        let safe: RLInsets
        if let spec, let m = marker {
            g = RLGeometry(originX: m.0.left, originY: m.0.top, scale: m.3, width: m.1, height: m.2)
            safe = spec.safeArea
        } else {
            g = RLGeometry(originX: 0, originY: 0, scale: 1, width: Double(window.bounds.width), height: Double(window.bounds.height))
            let i = window.safeAreaInsets
            safe = RLInsets(top: Double(i.top), left: Double(i.left), bottom: Double(i.bottom), right: Double(i.right))
        }
        var u = utsname()
        uname(&u)
        let machine = withUnsafeBytes(of: &u.machine) { raw in String(decoding: raw.prefix { $0 != 0 }, as: UTF8.self) }
        let real = "\(machine) \(Int(window.bounds.width)) × \(Int(window.bounds.height))"
        let hosted = spec != nil && marker != nil
        let systemTheme = window.traitCollection.userInterfaceStyle == .dark ? "dark" : "light"
        let theme = hosted ? (spec?.effectiveTheme(window: systemTheme) ?? systemTheme) : systemTheme
        let regular = hosted ? spec!.regular : window.traitCollection.horizontalSizeClass == .regular
        let name = hosted ? "\(Int(g.width)) × \(Int(g.height))" : real
        var snap = RLSnapshot(screen: req.screen, state: RLState(id: "\(req.screen)/\(req.state)", label: "\(req.screen) · \(req.state)"),
                              width: g.width, height: g.height, contentSize: contentSizeName(window.traitCollection.preferredContentSizeCategory),
                              theme: theme, density: 1, device: RLDevice(name: name, kind: regular ? "pad" : "phone"),
                              host: RLHostInfo(device: real, scale: hosted ? g.scale : nil, simulated: hosted), safeArea: safe)
        snap.toolkit = "in-app"
        if let c = ResponsiveLintHost.contentSize { snap.contentSize = contentSizeName(c) }
        let px = pixels(window)
        var kb: RLRect?
        if let k = keyboard, k.height > 0, k.minY < window.bounds.height { kb = rect(k) }
        Builder.fill(&snap, root: root, geometry: g, pixels: px?.0, pxPerPt: px?.1 ?? 1, keyboard: kb, audit: [],
                     options: Builder.Options(spacingScale: req.spacingScale, minTapTarget: req.minTapTarget))
        snap.screenshot = req.file + ".png"
        if let px, let data = png(px.2, geometry: g, pxPerPt: px.1) { try? data.write(to: dir.appendingPathComponent("capture.png")) }
        if let data = try? snap.json() { try? data.write(to: dir.appendingPathComponent("capture.json")) }
        try? Data(req.file.utf8).write(to: done)
    }
}
#elseif os(iOS)
/// Release: inert. Capture never runs and nothing reads the launch arguments.
public enum ResponsiveLintCapture {
    public static let argument = "-ResponsiveLintCapture"
    @MainActor public static func runIfRequested() {}
}
#endif
