import Foundation

/// A simulated device window: its size in points, the safe area the real device has, and its size class.
public struct RLSize: Equatable, Sendable {
    public var name: String
    public var width: Double, height: Double
    public var safeArea: RLInsets
    /// iPad full screen is regular width; iPhones in portrait are compact.
    public var regular: Bool
    public init(name: String, width: Double, height: Double, safeArea: RLInsets, regular: Bool) {
        self.name = name; self.width = width; self.height = height; self.safeArea = safeArea; self.regular = regular
    }

    public static let iPhoneSE1 = RLSize(name: "iPhone SE (1st gen) 320 × 568", width: 320, height: 568, safeArea: RLInsets(top: 20, left: 0, bottom: 0, right: 0), regular: false)
    public static let iPhone8 = RLSize(name: "iPhone 8 / SE 375 × 667", width: 375, height: 667, safeArea: RLInsets(top: 20, left: 0, bottom: 0, right: 0), regular: false)
    public static let iPhone14 = RLSize(name: "iPhone 14 390 × 844", width: 390, height: 844, safeArea: RLInsets(top: 47, left: 0, bottom: 34, right: 0), regular: false)
    public static let iPhoneProMax = RLSize(name: "iPhone 15 Pro Max 430 × 932", width: 430, height: 932, safeArea: RLInsets(top: 59, left: 0, bottom: 34, right: 0), regular: false)
    public static let iPadPortrait = RLSize(name: "iPad 768 × 1024", width: 768, height: 1024, safeArea: RLInsets(top: 24, left: 0, bottom: 0, right: 0), regular: true)
    public static let iPadLandscape = RLSize(name: "iPad landscape 1024 × 768", width: 1024, height: 768, safeArea: RLInsets(top: 24, left: 0, bottom: 0, right: 0), regular: true)

    /// The default sweep: four iPhones and an iPad both ways.
    public static let standard: [RLSize] = [.iPhoneSE1, .iPhone8, .iPhone14, .iPhoneProMax, .iPadPortrait, .iPadLandscape]

    /// The portrait safe area of real iPhones by screen height in points, for the device's own size.
    public static func portraitSafeArea(screenHeight h: Double) -> RLInsets? {
        switch Int(h.rounded()) {
        case 568, 667, 736: return RLInsets(top: 20, left: 0, bottom: 0, right: 0)
        case 812: return RLInsets(top: 44, left: 0, bottom: 34, right: 0)
        case 844, 926: return RLInsets(top: 47, left: 0, bottom: 34, right: 0)
        case 852, 932, 874, 956: return RLInsets(top: 59, left: 0, bottom: 34, right: 0)
        case 896: return RLInsets(top: 48, left: 0, bottom: 34, right: 0)
        default: return nil
        }
    }
}

/// Dynamic Type sizes, by the names UIContentSizeCategory uses, and the launch argument UIKit reads.
public enum RLContentSize {
    public static let names: [String: String] = [
        "extraSmall": "XS", "small": "S", "medium": "M", "large": "L", "extraLarge": "XL", "extraExtraLarge": "XXL", "extraExtraExtraLarge": "XXXL",
        "accessibilityMedium": "AccessibilityM", "accessibilityLarge": "AccessibilityL", "accessibilityExtraLarge": "AccessibilityXL",
        "accessibilityExtraExtraLarge": "AccessibilityXXL", "accessibilityExtraExtraExtraLarge": "AccessibilityXXXL",
    ]
    /// ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXL"], or nothing for "default".
    public static func launchArguments(_ size: String) -> [String] {
        guard size != "default", let short = names[size] else { return [] }
        return ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategory" + short]
    }
}

/// What the test asks the app's host for, passed as one launch argument: -ResponsiveLintHost "w=320;h=568;…".
public struct HostSpec: Equatable, Sendable {
    public var width: Double, height: Double
    public var safeArea: RLInsets
    public var regular: Bool
    public var theme: String?
    public static let argument = "-ResponsiveLintHost"
    public static let markerIdentifier = "responsivelint.host"

    public init(width: Double, height: Double, safeArea: RLInsets, regular: Bool, theme: String? = nil) {
        self.width = width; self.height = height; self.safeArea = safeArea; self.regular = regular; self.theme = theme
    }
    public init(_ size: RLSize, theme: String? = nil) { self.init(width: size.width, height: size.height, safeArea: size.safeArea, regular: size.regular, theme: theme) }

    /// The hosted child can have a different appearance from the physical window.
    public func effectiveTheme(window: String) -> String {
        if let theme, theme == "dark" || theme == "light" { return theme }
        return window
    }

    public var encoded: String {
        let n = { (v: Double) in v == v.rounded() ? String(Int(v)) : String(v) }
        var s = "w=\(n(width));h=\(n(height));t=\(n(safeArea.top));l=\(n(safeArea.left));b=\(n(safeArea.bottom));r=\(n(safeArea.right));c=\(regular ? "regular" : "compact")"
        if let theme { s += ";a=\(theme)" }
        return s
    }

    public init?(encoded: String) {
        var f = [String: String]()
        for part in encoded.split(separator: ";") {
            let kv = part.split(separator: "=", maxSplits: 1).map(String.init)
            if kv.count == 2 { f[kv[0]] = kv[1] }
        }
        guard let w = f["w"].flatMap(Double.init), let h = f["h"].flatMap(Double.init), w > 0, h > 0 else { return nil }
        let d = { (k: String) in f[k].flatMap(Double.init) ?? 0 }
        self.init(width: w, height: h, safeArea: RLInsets(top: d("t"), left: d("l"), bottom: d("b"), right: d("r")), regular: f["c"] == "regular", theme: f["a"])
    }

    /// The spec in a process's arguments, if the test asked for one.
    public static func from(arguments: [String]) -> HostSpec? {
        guard let i = arguments.firstIndex(of: argument), i + 1 < arguments.count else { return nil }
        return HostSpec(encoded: arguments[i + 1])
    }

    /// The marker the host shows so the collector can find the simulated window: "w=320;h=568;s=0.857".
    public static func marker(width: Double, height: Double, scale: Double) -> String {
        String(format: "w=%g;h=%g;s=%.5f", width, height, scale)
    }
    /// Is this accessibility element the host's size marker? With the accessibility runtime on it can come back
    /// through a proxy element without its identifier, so its label alone is enough when it has no identifier.
    public static func isMarker(label: String, identifier: String) -> Bool {
        parseMarker(label) != nil && (identifier == markerIdentifier || identifier.isEmpty)
    }

    /// In-app capture keeps an element inside a scroll view only when at least half its height is visible in the
    /// scroll view's visible area (bounds less content insets): lazy stacks keep off-screen rows with stale frames,
    /// and content under a pinned header is not on screen. `clip` nil means no scroll view above.
    public static func keeps(frame: RLRect, clip: RLRect?) -> Bool {
        guard let clip else { return true }
        let shown = frame.intersection(clip)
        return !shown.isEmpty && shown.height >= 0.5 * frame.height
    }

    public static func parseMarker(_ s: String) -> (width: Double, height: Double, scale: Double)? {
        var f = [String: Double]()
        for part in s.split(separator: ";") {
            let kv = part.split(separator: "=", maxSplits: 1)
            if kv.count == 2, let v = Double(kv[1]) { f[String(kv[0])] = v }
        }
        guard let w = f["w"], let h = f["h"], let s = f["s"], s > 0 else { return nil }
        return (w, h, s)
    }
}
