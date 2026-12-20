// swift-tools-version:5.10
// ResponsiveLint for iPhone and iPad. The sources are in ios/; this manifest sits at the repository root so the
// package can be added by git URL as well as by local path. See ios/README.md.
import PackageDescription

let package = Package(
    name: "ResponsiveLintIOS",
    platforms: [.iOS(.v17), .macOS(.v13)],
    products: [
        // Link into a UI test target: drives the app, sweeps sizes and Dynamic Type, writes snapshots.
        .library(name: "ResponsiveLintIOS", targets: ["ResponsiveLintIOS"]),
        // Link into the app (Debug): resizes the root view to each simulated device when the test asks.
        .library(name: "ResponsiveLintHost", targets: ["ResponsiveLintHost"]),
        .library(name: "ResponsiveLintCore", targets: ["ResponsiveLintCore"]),
    ],
    targets: [
        .target(name: "ResponsiveLintCore", path: "ios/Sources/ResponsiveLintCore"),
        .target(name: "ResponsiveLintIOS", dependencies: ["ResponsiveLintCore"], path: "ios/Sources/ResponsiveLintIOS",
                linkerSettings: [.linkedFramework("XCTest")]),
        .target(name: "ResponsiveLintHost", dependencies: ["ResponsiveLintCore"], path: "ios/Sources/ResponsiveLintHost"),
        .testTarget(name: "ResponsiveLintCoreTests", dependencies: ["ResponsiveLintCore"], path: "ios/Tests/ResponsiveLintCoreTests"),
    ]
)
