import Foundation

/// A rectangle in points, window coordinates: {left, top, right, bottom}, as in docs/snapshot-format.md.
public struct RLRect: Codable, Equatable, Sendable {
    public var left: Double, top: Double, right: Double, bottom: Double
    public init(left: Double, top: Double, right: Double, bottom: Double) {
        self.left = left; self.top = top; self.right = right; self.bottom = bottom
    }
    public init(x: Double, y: Double, width: Double, height: Double) { self.init(left: x, top: y, right: x + width, bottom: y + height) }
    public var width: Double { right - left }
    public var height: Double { bottom - top }
    public var area: Double { max(0, width) * max(0, height) }
    public var isEmpty: Bool { width <= 0 || height <= 0 }
    public func intersection(_ o: RLRect) -> RLRect {
        RLRect(left: max(left, o.left), top: max(top, o.top), right: min(right, o.right), bottom: min(bottom, o.bottom))
    }
    public func contains(_ o: RLRect, slack: Double = 0.5) -> Bool {
        o.left >= left - slack && o.right <= right + slack && o.top >= top - slack && o.bottom <= bottom + slack
    }
    /// Rounded to a tenth, for the JSON.
    public var rounded: RLRect {
        let r = { (v: Double) in (v * 10).rounded() / 10 }
        return RLRect(left: r(left), top: r(top), right: r(right), bottom: r(bottom))
    }
}

public struct RLInsets: Codable, Equatable, Sendable {
    public var top: Double, left: Double, bottom: Double, right: Double
    public init(top: Double, left: Double, bottom: Double, right: Double) { self.top = top; self.left = left; self.bottom = bottom; self.right = right }
    public static let zero = RLInsets(top: 0, left: 0, bottom: 0, right: 0)
}

public struct RLState: Codable, Equatable, Sendable {
    public var id: String, label: String
    public init(id: String, label: String) { self.id = id; self.label = label }
}

public struct RLContrast: Codable, Equatable, Sendable {
    public var ratio: Double, fg: String, bg: String, large: Bool
}

/// One element that draws its own text. `rects` holds one box per line, measured from the render.
public struct RLText: Codable, Sendable {
    public var key: String, text: String, role: String, z: Int, within: [String], ignore: [String]
    public var pinned = false
    public var rects: [RLRect]
    public var enabled: Bool
    public var contrast: RLContrast?
}

/// A text the system reports as cut (the accessibility audit's "text clipped"), with how it is cut.
public struct RLClip: Codable, Sendable {
    public var key: String, text: String, rect: RLRect
    public var clipsX: Bool, clipsY: Bool, ellipsis: Bool, cut: Bool
    public var contentWidth: Double?, boxWidth: Double, contentHeight: Double?, boxHeight: Double
    public var kind: String, source: String, ignore: [String]
}

public struct RLControl: Codable, Sendable {
    public var key: String, text: String, tag: String, rect: RLRect, visible: Bool, opacity: Double, enabled: Bool, ignore: [String]
}

/// Every leaf the native rules look at: texts, controls and images.
public struct RLElement: Codable, Sendable {
    public var key: String, role: String, text: String, rect: RLRect
    public var scrolls: Bool, enabled: Bool, focused: Bool
    public var ignore: [String]
}

/// An icon: an image, or a button that shows only a glyph. `box` is the glyph box compared within a group
/// (`boxKind` is "ink" for a measured glyph, including images, or "frame" if no ink was found).
public struct RLIcon: Codable, Sendable {
    public var key: String, text: String, name: String?
    public var rect: RLRect, box: RLRect, boxKind: String
    public var ink: RLRect?
    public var stroke: Double?
    public var ignore: [String]
}

public struct RLCulprit: Codable, Sendable { public var key: String, text: String, right: Double, ignore: [String]? = nil }
public struct RLOverflow: Codable, Sendable { public var pageWidth: Double, viewport: Double, culprits: [RLCulprit] }
public struct RLSizeInfo: Codable, Sendable { public var width: Double, height: Double }
public struct RLDevice: Codable, Sendable {
    public var name: String, kind: String
    public init(name: String, kind: String) { self.name = name; self.kind = kind }
}
public struct RLHostInfo: Codable, Sendable {
    /// The real device (model identifier and screen size), the scale the simulated window was drawn at, and
    /// whether the window was simulated by ResponsiveLintHost.
    public var device: String, scale: Double?, simulated: Bool
    public init(device: String, scale: Double?, simulated: Bool) { self.device = device; self.scale = scale; self.simulated = simulated }
}
public struct RLAuditIssue: Codable, Sendable { public var type: String, key: String?, text: String?, detail: String }

/// One render of one state at one size and Dynamic Type size. Format: responsivelint-snapshot/1.
public struct RLSnapshot: Codable, Sendable {
    public var format = "responsivelint-snapshot/1"
    public var platform = "ios"
    public var toolkit = "xcuitest"
    public var screen: String
    public var state: RLState
    public var width: Double, height: Double
    public var window: RLSizeInfo
    public var contentSize: String
    public var theme: String
    public var density: Double
    public var screenshot: String?
    public var device: RLDevice
    public var host: RLHostInfo
    public var safeArea: RLInsets
    public var keyboard: RLRect?
    public var texts: [RLText] = []
    public var clips: [RLClip] = []
    public var controls: [RLControl] = []
    public var elements: [RLElement] = []
    public var icons: [RLIcon] = []
    public var overflow: RLOverflow?
    public var spacingScale: [Double]?
    public var minTapTarget: Double?
    public var audit: [RLAuditIssue] = []

    public init(screen: String, state: RLState, width: Double, height: Double, contentSize: String, theme: String, density: Double,
                device: RLDevice, host: RLHostInfo, safeArea: RLInsets) {
        self.screen = screen; self.state = state; self.width = width; self.height = height
        self.window = RLSizeInfo(width: width, height: height)
        self.contentSize = contentSize; self.theme = theme; self.density = density
        self.device = device; self.host = host; self.safeArea = safeArea
    }

    public func json() throws -> Data {
        let e = JSONEncoder()
        e.outputFormatting = [.sortedKeys]
        return try e.encode(self)
    }
}

/// File and attachment names. Attachments are named rl__<screen>__<state>__<file> so `responsivelint ios`
/// can put them back at <screen>/<state>/<file> after exporting the .xcresult.
public enum RLNames {
    public static func slug(_ s: String) -> String {
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-")
        var out = ""
        var dash = false
        for u in s.unicodeScalars {
            if allowed.contains(u) { out.unicodeScalars.append(u); dash = false } else if !dash { out += "-"; dash = true }
        }
        let t = out.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return t.isEmpty ? "screen" : String(t.prefix(60))
    }
    public static func render(width: Double, height: Double, contentSize: String, theme: String, simulated: Bool = false) -> String {
        "\(simulated ? "simulated" : "device")-w\(Int(width.rounded()))-h\(Int(height.rounded()))-\(contentSize)-\(theme)"
    }
    public static func attachment(screen: String, state: String, file: String) -> String {
        "rl__\(slug(screen))__\(slug(state))__\(file)"
    }
}
