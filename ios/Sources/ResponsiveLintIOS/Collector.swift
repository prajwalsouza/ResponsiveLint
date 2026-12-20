#if os(iOS) && canImport(XCTest)
import XCTest
import UIKit
import ResponsiveLintCore

/// Reads one render of the app under test: the accessibility tree (XCUIElementSnapshot), the screenshot and,
/// optionally, the system accessibility audit's "text clipped" issues. Builder does the rest.
@MainActor
enum Collector {
    static func role(_ t: XCUIElement.ElementType) -> String {
        switch t {
        case .application: return "application"
        case .window: return "window"
        case .button: return "button"
        case .staticText: return "staticText"
        case .textField: return "textField"
        case .secureTextField: return "secureTextField"
        case .searchField: return "searchField"
        case .textView: return "textView"
        case .image: return "image"
        case .icon: return "image"
        case .cell: return "cell"
        case .table: return "table"
        case .collectionView: return "collectionView"
        case .scrollView: return "scrollView"
        case .switch: return "switch"
        case .toggle: return "toggle"
        case .slider: return "slider"
        case .stepper: return "stepper"
        case .link: return "link"
        case .tab: return "tab"
        case .tabBar: return "tabBar"
        case .segmentedControl: return "segmentedControl"
        case .navigationBar: return "navigationBar"
        case .toolbar: return "toolbar"
        case .keyboard: return "keyboard"
        case .pickerWheel: return "pickerWheel"
        case .menuButton: return "menuButton"
        case .popUpButton: return "popUpButton"
        case .webView: return "webView"
        case .alert: return "alert"
        case .sheet: return "sheet"
        case .menuItem: return "menuItem"
        case .disclosureTriangle: return "disclosureTriangle"
        case .incrementArrow: return "incrementArrow"
        case .decrementArrow: return "decrementArrow"
        case .progressIndicator: return "progressIndicator"
        case .activityIndicator: return "activityIndicator"
        case .pageIndicator: return "pageIndicator"
        case .statusBar: return "statusBar"
        case .group: return "group"
        case .map: return "map"
        default: return "other"
        }
    }

    static func elementType(_ role: String) -> XCUIElement.ElementType {
        switch role {
        case "button": return .button
        case "cell": return .cell
        case "tab": return .tab
        case "textField": return .textField
        case "searchField": return .searchField
        case "textView": return .textView
        case "staticText": return .staticText
        case "image": return .image
        case "link": return .link
        default: return .any
        }
    }

    static func rect(_ f: CGRect) -> RLRect { RLRect(x: Double(f.minX), y: Double(f.minY), width: Double(f.width), height: Double(f.height)) }

    struct Tree {
        var root: RLNode
        var keyboard: RLRect?
        var marker: (frame: RLRect, width: Double, height: Double, scale: Double)?
    }

    static func tree(_ app: XCUIApplication) throws -> Tree {
        let snap = try app.snapshot()
        var keyboard: RLRect?
        var marker: (RLRect, Double, Double, Double)?
        func convert(_ s: XCUIElementSnapshot) -> RLNode? {
            if s.elementType == .keyboard { keyboard = rect(s.frame); return nil }
            if s.identifier == HostSpec.markerIdentifier, let m = HostSpec.parseMarker(s.label) { marker = (rect(s.frame), m.width, m.height, m.scale) }
            let value = (s.value as? String) ?? ""
            return RLNode(role: role(s.elementType), identifier: s.identifier, label: s.label, value: value,
                          placeholder: s.placeholderValue ?? "", frame: rect(s.frame), enabled: s.isEnabled, focused: s.hasFocus,
                          children: s.children.compactMap(convert))
        }
        let root = convert(snap) ?? RLNode(role: "application", frame: rect(snap.frame))
        return Tree(root: root, keyboard: keyboard, marker: marker.map { (frame: $0.0, width: $0.1, height: $0.2, scale: $0.3) })
    }

    static func pixels(_ image: UIImage) -> PixelBuffer? {
        guard let cg = image.cgImage else { return nil }
        let w = cg.width, h = cg.height
        var data = [UInt8](repeating: 0, count: w * h * 4)
        let ok: Bool = data.withUnsafeMutableBytes { raw in
            guard let ctx = CGContext(data: raw.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
            return true
        }
        return ok ? PixelBuffer(width: w, height: h, data: data) : nil
    }

    static var machine: String {
        var u = utsname()
        uname(&u)
        return withUnsafeBytes(of: &u.machine) { raw in String(decoding: raw.prefix { $0 != 0 }, as: UTF8.self) }
    }

    /// The render's PNG: the simulated window cut out of the screenshot, at one pixel a point.
    static func png(_ image: UIImage, geometry g: RLGeometry, pxPerPt: Double) -> Data? {
        guard let cg = image.cgImage else { return nil }
        let crop = CGRect(x: g.originX * pxPerPt, y: g.originY * pxPerPt, width: g.width * g.scale * pxPerPt, height: g.height * g.scale * pxPerPt).integral
        guard let part = cg.cropping(to: crop) else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let size = CGSize(width: g.width, height: g.height)
        return UIGraphicsImageRenderer(size: size, format: format).pngData { _ in UIImage(cgImage: part).draw(in: CGRect(origin: .zero, size: size)) }
    }

    struct Result { var snapshot: RLSnapshot; var png: Data?; var hosted: Bool }

    static func capture(_ app: XCUIApplication, screen: String, state: RLState, size: RLSize?, contentSize: String, theme: String,
                        sweep: ResponsiveLint.Sweep) throws -> Result {
        let shot = XCUIScreen.main.screenshot()
        let image = shot.image
        let screenSize = UIScreen.main.bounds.size
        let pxPerPt = Double(image.cgImage?.width ?? Int(screenSize.width)) / Double(screenSize.width)
        let t = try tree(app)
        let real = "\(machine) \(Int(screenSize.width)) × \(Int(screenSize.height))"
        let g: RLGeometry
        let safe: RLInsets
        var hosted = false
        if size != nil, let m = t.marker {
            g = RLGeometry(originX: m.frame.left, originY: m.frame.top, scale: m.scale, width: m.width, height: m.height)
            safe = size!.safeArea
            hosted = true
        } else {
            g = RLGeometry(originX: 0, originY: 0, scale: 1, width: Double(screenSize.width), height: Double(screenSize.height))
            safe = RLSize.portraitSafeArea(screenHeight: Double(screenSize.height)) ?? Collector.runnerSafeArea()
        }
        var issues: [RLAuditInput] = []
        if sweep.audit {
            try? app.performAccessibilityAudit(for: [.textClipped]) { issue in
                let el = issue.element
                issues.append(RLAuditInput(type: "textClipped", frame: el.map { rect($0.frame) }, label: el?.label, detail: issue.compactDescription))
                return true
            }
        }
        let device = RLDevice(name: hosted ? size!.name : real, kind: (hosted ? size!.regular : UIDevice.current.userInterfaceIdiom == .pad) ? "pad" : "phone")
        var snap = RLSnapshot(screen: screen, state: state, width: g.width, height: g.height, contentSize: contentSize, theme: theme, density: 1,
                              device: device, host: RLHostInfo(device: real, scale: hosted ? g.scale : nil, simulated: hosted), safeArea: safe)
        Builder.fill(&snap, root: t.root, geometry: g, pixels: pixels(image), pxPerPt: pxPerPt, keyboard: t.keyboard, audit: issues,
                     options: Builder.Options(spacingScale: sweep.spacingScale, minTapTarget: sweep.minTapTarget))
        return Result(snapshot: snap, png: png(image, geometry: g, pxPerPt: pxPerPt), hosted: hosted)
    }

    static func runnerSafeArea() -> RLInsets {
        let w = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.windows.first }.first
        guard let i = w?.safeAreaInsets else { return .zero }
        return RLInsets(top: Double(i.top), left: Double(i.left), bottom: Double(i.bottom), right: Double(i.right))
    }
}
#endif
