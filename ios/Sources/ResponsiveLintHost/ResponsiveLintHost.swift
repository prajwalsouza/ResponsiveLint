// Debug builds only: the simulated sizes and in-app capture compile only with DEBUG. Release gets inert shims with
// the same entry points, so `.responsiveLintHost()` and `ResponsiveLintHost.wrap(_:)` can stay in the app's code.
#if os(iOS) && DEBUG
import UIKit
import SwiftUI
import ResponsiveLintCore

/// The app side of ResponsiveLint's size sweep. A real iPhone has one screen size, so when the UI test launches
/// the app with `-ResponsiveLintHost "w=320;h=568;…"`, the host lays the app's root view out in a window of that
/// size (scaled down to fit when it is larger than the screen), with that device's safe area and size class.
/// Without the argument it does nothing, so it is safe to leave in a Debug build.
///
/// SwiftUI: `WindowGroup { ContentView().responsiveLintHost() }` (the outermost modifier).
/// UIKit:   `window.rootViewController = ResponsiveLintHost.wrap(rootViewController)`.
public enum ResponsiveLintHost {
    /// The size the test asked for, if any.
    /// From the `-ResponsiveLintHost` launch argument, or the RL_HOST environment variable (devicectl passes it as
    /// DEVICECTL_CHILD_RL_HOST).
    public static var spec: HostSpec? {
        HostSpec.from(arguments: ProcessInfo.processInfo.arguments) ?? ProcessInfo.processInfo.environment["RL_HOST"].flatMap(HostSpec.init(encoded:))
    }

    /// A Dynamic Type size asked for by environment (RL_CONTENT_SIZE=accessibilityExtraLarge), for launches that
    /// cannot pass -UIPreferredContentSizeCategoryName. Applied as a trait override, so the system setting is untouched.
    public static var contentSize: UIContentSizeCategory? {
        guard let name = ProcessInfo.processInfo.environment["RL_CONTENT_SIZE"], name != "default", let short = RLContentSize.names[name] else { return nil }
        return UIContentSizeCategory(rawValue: "UICTContentSizeCategory" + short)
    }

    @MainActor public static func wrap(_ root: UIViewController) -> UIViewController {
        ResponsiveLintCapture.runIfRequested()
        guard let spec else {
            if let c = contentSize { root.traitOverrides.preferredContentSizeCategory = c }
            return root
        }
        return HostContainer(spec: spec, child: root)
    }
}

/// Lays the child out at the simulated size: bounds of that size, scaled to fit inside the real safe area, with
/// the simulated device's safe area, size class and (when asked) appearance. Layout happens at the simulated size;
/// only the drawing is scaled, so frames read back from the accessibility tree divide out exactly.
public final class HostContainer: UIViewController {
    let spec: HostSpec
    let child: UIViewController
    private let marker = UIView()

    public init(spec: HostSpec, child: UIViewController) {
        self.spec = spec
        self.child = child
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    public override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(white: 0.5, alpha: 1)
        // The marker tells the collector where the simulated window is and at what scale.
        marker.isAccessibilityElement = true
        marker.accessibilityIdentifier = HostSpec.markerIdentifier
        marker.isUserInteractionEnabled = false
        view.addSubview(marker)
        addChild(child)
        view.addSubview(child.view)
        child.didMove(toParent: self)
        child.view.clipsToBounds = true
        child.additionalSafeAreaInsets = UIEdgeInsets(top: spec.safeArea.top, left: spec.safeArea.left, bottom: spec.safeArea.bottom, right: spec.safeArea.right)
        child.traitOverrides.horizontalSizeClass = spec.regular ? .regular : .compact
        child.traitOverrides.verticalSizeClass = .regular
        if let c = ResponsiveLintHost.contentSize { child.traitOverrides.preferredContentSizeCategory = c }
        if spec.theme == "dark" { child.overrideUserInterfaceStyle = .dark } else if spec.theme == "light" { child.overrideUserInterfaceStyle = .light }
    }

    public override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let avail = view.bounds.inset(by: view.safeAreaInsets)
        let w = CGFloat(spec.width), h = CGFloat(spec.height)
        let s = min(1, avail.width / w, avail.height / h)
        child.view.transform = .identity
        child.view.bounds = CGRect(x: 0, y: 0, width: w, height: h)
        child.view.transform = CGAffineTransform(scaleX: s, y: s)
        child.view.center = CGPoint(x: avail.minX + w * s / 2, y: avail.minY + h * s / 2)
        marker.frame = child.view.frame
        marker.accessibilityLabel = HostSpec.marker(width: spec.width, height: spec.height, scale: Double(s))
    }
}

private struct HostRepresentable: UIViewControllerRepresentable {
    let spec: HostSpec
    let content: AnyView
    // Carry app values and environment objects across the hosting boundary on every update.
    private func root(_ context: Context) -> AnyView {
        var values = context.environment
        values.horizontalSizeClass = spec.regular ? .regular : .compact
        values.verticalSizeClass = .regular
        if let size = ResponsiveLintHost.contentSize, let type = DynamicTypeSize(size) { values.dynamicTypeSize = type }
        if spec.theme == "dark" { values.colorScheme = .dark }
        if spec.theme == "light" { values.colorScheme = .light }
        return AnyView(content.environment(\.self, values))
    }
    func makeUIViewController(context: Context) -> HostContainer {
        HostContainer(spec: spec, child: UIHostingController(rootView: root(context)))
    }
    func updateUIViewController(_ vc: HostContainer, context: Context) {
        (vc.child as? UIHostingController<AnyView>)?.rootView = root(context)
    }
}

private struct HostModifier: ViewModifier {
    let spec = ResponsiveLintHost.spec
    func body(content: Content) -> some View {
        Group {
            if let spec {
                HostRepresentable(spec: spec, content: AnyView(content)).ignoresSafeArea()
            } else if let c = ResponsiveLintHost.contentSize, let d = DynamicTypeSize(c) {
                content.dynamicTypeSize(d)
            } else {
                content
            }
        }
        .onAppear { ResponsiveLintCapture.runIfRequested() }
    }
}

public extension View {
    /// Lets ResponsiveLint's UI test lay this view out at other device sizes. Inactive unless the test asks.
    func responsiveLintHost() -> some View { modifier(HostModifier()) }
}
#elseif os(iOS)
import UIKit
import SwiftUI
import ResponsiveLintCore

/// Release: inert. No launch argument or environment variable is read; the root view is returned unchanged.
public enum ResponsiveLintHost {
    public static var spec: HostSpec? { nil }
    public static var contentSize: UIContentSizeCategory? { nil }
    @MainActor public static func wrap(_ root: UIViewController) -> UIViewController { root }
}

public extension View {
    /// Release: returns the view unchanged.
    func responsiveLintHost() -> some View { self }
}
#endif
