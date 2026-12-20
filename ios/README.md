# ResponsiveLint for iPhone and iPad

Check a SwiftUI or UIKit screen at several sizes and with bigger text. An Xcode UI test runs the app and saves a snapshot of each layout. Each snapshot contains measurements in a JSON file and, when available, a PNG screenshot. The command turns them into a report.

You need a Mac with Xcode 15.3 or newer (Swift 5.10), an app targeting iOS 17 or newer, and Node.js 20 or newer for the report. Use a phone or an iOS simulator supported by your app for the UI test. The two shell scripts that run apps in this repository require a connected iPhone. Reading an existing snapshot folder needs only Node.js. Extracting snapshots from an Xcode test result needs Xcode 16 or newer for `xcresulttool export attachments`. Check with `xcrun xcresulttool help export attachments`. The command replaces only folders marked by its own exporter. Move an older export aside or read it as a snapshot folder.

## 1. Add the package

In Xcode, choose **File → Add Package Dependencies**. Paste this address into the search field.

```text
https://github.com/prajwalsouza/ResponsiveLint.git
```

Choose a revision containing 0.3.2 and click **Add Package**. For a local checkout, use **Add Local** and select the folder containing `Package.swift`, one level above `ios`.

If your app has no UI test target, choose **File → New → Target → iOS UI Testing Bundle** and select your app. Assign the package products in the target settings under **General → Frameworks, Libraries, and Embedded Content** or **Build Phases → Link Binary With Libraries**.

| Product | Target | Purpose |
| --- | --- | --- |
| `ResponsiveLintHost` | App | Fits other screen sizes into the running app in Debug. |
| `ResponsiveLintIOS` | UI tests | Launches the app and attaches snapshots to the test result. |
| `ResponsiveLintCore` | UI tests, if you use `RLSize` directly | Provides the shared types. Both libraries already depend on it. |

## 2. Run the app in Debug

In **Product → Scheme → Edit Scheme → Test**, use the Debug configuration and include the UI test target in the test plan. In Release builds the in-app helper does nothing. It returns the original view and ignores capture requests.

For SwiftUI, add `import ResponsiveLintHost` at the top of your app file. In your existing `App` body, put the modifier last on the root view. Replace `ContentView()` with your own view.

```swift
WindowGroup {
    ContentView().responsiveLintHost()
}
```

For UIKit, add the same import and wrap your existing root controller when you set up the window.

```swift
window.rootViewController = ResponsiveLintHost.wrap(root)
```

Without the helper, the test can still change text size at the current screen size.

## 3. Take snapshots

Add this file to the UI test target. For a first run it checks the opening screen without tapping anything. Use sample data because screenshots and labels can contain whatever is on screen.

```swift
import XCTest
import ResponsiveLintIOS

@MainActor
final class LayoutLint: XCTestCase {
    func testHome() {
        var sweep = ResponsiveLint.Sweep()
        sweep.explore = false
        let run = ResponsiveLint.sweep(XCUIApplication(), screen: "Home", sweep: sweep, in: self)
        XCTAssertGreaterThan(run.renders, 0, run.skipped.joined(separator: "\n"))
        XCTAssertTrue(run.hosted, "Check the Debug build and the root view modifier")
    }
}
```

`Home` names the screen in the report. It does not navigate there. To reach another screen, pass a trailing closure to `sweep` with the steps to open it. The closure runs after every launch.

From the project directory, list the destinations. Replace `App` with your project and scheme names. For a workspace, use `-workspace App.xcworkspace` in both commands.

```sh
xcodebuild -project App.xcodeproj -scheme App -showdestinations
```

Pick a destination ID from that list. Replace `AppUITests` with the UI test target name. For a physical phone, configure signing for both targets and unlock the phone. Use a fresh result path for each run.

```sh
xcodebuild test -project App.xcodeproj -scheme App -configuration Debug \
  -destination 'id=YOUR_DESTINATION_ID' -only-testing:AppUITests/LayoutLint/testHome \
  -resultBundlePath Home.xcresult
```

Check the test log for the number of layouts captured and any skipped steps. Passing the test means snapshots were taken. The next step checks them for layout mistakes.

## 4. Read the report

```sh
npx responsivelint ios Home.xcresult --html ios-report.html --json ios-report.json
open ios-report.html
```

The command exports the attachments into `Home-responsivelint/<screen>/<state>/`. You can pass `Home-responsivelint` directly on later runs. Exit code 1 means the report found errors, or warnings with `--strict`.

Start with **Element** and **Where**. Match the label to the screenshot and check the size and screen state. For example, if a title is cut off only with larger text, look for a fixed height or a one-line limit under **Try**. Check the layout yourself before changing it. Repeat the test after the change.

## Sizes, text and taps

- The test captures the device's own size. In Debug the host also lays out the root view at four phone sizes (320 × 568, 375 × 667, 390 × 844 and 430 × 932 points) and two tablet sizes (768 × 1024 and 1024 × 768). It sets the usable area and the compact or regular width class, then scales the drawing to fit. An iPhone still identifies itself as a phone. Check tablet-specific code on an iPad or iPad simulator.
- Dynamic Type is the system text size. The test tries the current setting and accessibility XL. Set `sweep.themes = ["light", "dark"]` for both appearances at simulated sizes. The device's own size uses its current appearance in the UI test. The SwiftUI host forwards inherited environment values and objects. It replaces the size classes, requested appearance and requested Dynamic Type size for the simulated layout.
- The collector reads positions and labels from the app's accessibility tree, the list of elements exposed to assistive tools. It estimates text lines, contrast and icon weight from pixels. Hidden accessibility details, scaled drawings and uneven backgrounds can make estimates unreliable. The system accessibility audit supplies clipping issues when available.
- Remove `sweep.explore = false` to try one tap per launch. By default the test keeps up to six new states, such as an open menu. It can focus fields without typing to check the keyboard at the device's own size. The software keyboard must be visible.
- The test skips names like Send and Delete, but a label cannot guarantee what a tap does. Use test accounts. Add `rl-never` to a control or container's accessibility identifier to exclude it. `sweep.neverTap` skips listed labels or identifiers. `sweep.onlyTap` narrows the allowed controls. Safety checks still apply after every launch. The test skips ambiguous matches and logs the reason.
- Set `sweep.spacingScale` to your allowed gaps in points or pass `--spacing-scale 0,4,8,12,16,24,32` to the command. To silence an intentional finding, append a marker to the identifier, for example `"garden.star rl-ignore=small-tap-target"`.

## Options

| Option | What it does |
| --- | --- |
| `--spacing-scale 0,4,8,12,16` | Allowed gaps in points. Without a custom scale, the built-in scale gives notes. |
| `--min-tap-target 44` | The smallest tap target, in pt. |
| `--min-contrast 4.5`, `--min-large-contrast 3` | Minimum ratios for regular and large text. A reading of 4.48 fails 4.5. The lowest reading determines severity before rounding. |
| `--pair-tolerance 1` | How far gaps of one kind of pair (icon → text, …) may differ, in pt. |
| `--icon-tolerance 1` | How far icons in one group may differ in size, in points. A difference of up to 10% of the usual size is always allowed. |

## Capture on a connected iPhone without a UI test runner

Install and launch the Debug app with the host from step 2. In a checkout of this repository, run the following from the root with your bundle identifier and device ID. The scripts are separate from the npm package.

```sh
xcrun devicectl list devices
BUNDLE=com.example.app DEVICE=YOUR_DEVICE_ID OUT="$PWD/captures" ios/scripts/capture-app.sh
npx responsivelint ios captures --html captures.html
```

The script sets `RL_CAPTURE` for each launch. The app reads its own accessibility elements, draws the window and writes `capture.json` and `capture.png` under `Library/Caches/responsivelint`. The script copies them off the phone. This Debug-only path uses a private accessibility library. It has no automatic menu discovery or system clipping audit.

By default the app opens its starting screen. If your app reads a route from a launch variable, set `SCREEN_ENV` to that variable's name and pass the route names as arguments. Use `SIZES=device` and `FOCUS='*'` to focus the first matching field at the phone's own size. Set `THEMES=light,dark` for both appearances. The script sets `RL_THEME` for the window and uses `RL_HOST` for simulated sizes and `RL_CONTENT_SIZE` for text size.

## Check the sample app

The sample in `ios/Fixture` targets physical iPhones only. It has a screen with deliberate mistakes and a clean screen. From the repository root, replace the team and device IDs to run both.

```sh
TEAM=YOUR_TEAM_ID ios/scripts/run-fixture.sh YOUR_DEVICE_ID
```

Check the Xcode test result and the reports under `~/Library/Caches/responsivelint-ios/results`. The script prints results even when a test fails. Set `RL_SIZES=device` for just the phone's size.

On a Mac, `swift test` checks the shared code without a phone. Run `RL_WRITE_FIXTURE="$PWD/fixtures/ios/synthetic" swift test` to regenerate the sample snapshots for `test/ios.test.js`. Run `ios/scripts/check-release.sh` with Xcode to check the Debug and Release object files without a device.
