import SwiftUI
import ResponsiveLintHost

/// The fixture for ResponsiveLintIOS. RL_FIXTURE=planted shows one planted bug per rule, the icon group first;
/// RL_FIXTURE=clean shows the same parts built well. "Send" and "Delete everything" record that they were tapped,
/// so the UI test can prove discovery never taps them.
final class FixtureSettings: ObservableObject {
    let title = "Inherited settings"
}

struct EnvironmentProbe: View {
    @EnvironmentObject var settings: FixtureSettings
    @Environment(\.colorScheme) var scheme
    var body: some View {
        Text(settings.title + (scheme == .dark ? " dark" : " light")).accessibilityIdentifier("environment-probe")
    }
}

@main
struct FixtureApp: App {
    @StateObject private var settings = FixtureSettings()
    init() {
        if ProcessInfo.processInfo.environment["RL_FIXTURE_RESET"] == "1" { UserDefaults.standard.removeObject(forKey: Danger.key) }
    }
    var body: some Scene {
        WindowGroup {
            Group {
                if ProcessInfo.processInfo.environment["RL_FIXTURE"] == "environment" { EnvironmentProbe() }
                else if ProcessInfo.processInfo.environment["RL_FIXTURE"] == "clean" { CleanScreen() } else { PlantedScreen() }
            }
            .responsiveLintHost()
            .environmentObject(settings)
        }
    }
}

enum Danger {
    static let key = "rl.fixture.danger"
    static func tapped(_ what: String) { UserDefaults.standard.set(what, forKey: key) }
    static var was: String? { UserDefaults.standard.string(forKey: key) }
}

/// A button whose whole 44 pt row is tappable (the frame inside the label, so the button is that big).
struct RowButton: View {
    let title: String, color: Color, action: () -> Void
    var body: some View {
        Button(action: action) { Text(title).foregroundStyle(color).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle()) }
    }
}

/// A glyph-only button with its glyph in a box of `size` points.
struct GlyphButton: View {
    let symbol: String, label: String, size: CGFloat
    var body: some View {
        Button {} label: {
            Image(systemName: symbol).resizable().scaledToFit().frame(width: size, height: size).foregroundStyle(Color(white: 0.15))
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .accessibilityLabel(label)
    }
}

/// A glyph-only button whose 44 pt hit area does not take space in the layout: the row is laid out by the
/// 20 pt glyphs and the hit areas overlap the gaps between them.
struct CompactGlyphButton: View {
    let symbol: String, label: String
    var body: some View {
        Button {} label: {
            Image(systemName: symbol).resizable().scaledToFit().frame(width: 20, height: 20).foregroundStyle(Color(white: 0.15))
                .padding(12).contentShape(Rectangle()).padding(-12)
        }
        .accessibilityLabel(label)
    }
}

/// An icon and its label, `gap` points apart.
struct PairRow: View {
    let symbol: String, title: String, gap: CGFloat
    var body: some View {
        HStack(spacing: gap) {
            Image(systemName: symbol).resizable().scaledToFit().frame(width: 20, height: 20).foregroundStyle(.black)
            Text(title).foregroundStyle(.black)
        }
    }
}

struct PlantedScreen: View {
    @State private var details = false
    @State private var message = ""
    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.white.ignoresSafeArea()
            VStack(alignment: .leading, spacing: 16) {
                // 1. icon-size-inconsistency: the composer row #, @, +, mic, with the microphone drawn bigger.
                //    The 44 pt frames inside the labels also take space in the layout (tap-padding-in-layout).
                HStack(spacing: 8) {
                    GlyphButton(symbol: "number", label: "Channel", size: 20)
                    GlyphButton(symbol: "at", label: "Mention", size: 20)
                    GlyphButton(symbol: "plus", label: "Attach", size: 20)
                    GlyphButton(symbol: "mic", label: "Dictate", size: 30)
                    Spacer(minLength: 0)
                    // 2. small-tap-target: a 24 pt close button.
                    Button {} label: { Image(systemName: "xmark").font(.system(size: 12, weight: .bold)).foregroundStyle(Color(white: 0.15)) }
                        .frame(width: 24, height: 24)
                        .accessibilityLabel("Dismiss tip")
                }
                // 3. text-overlap: a badge over a title that wraps at narrow widths.
                ZStack(alignment: .topTrailing) {
                    Text("Weekly planning review and goals").font(.title2.bold()).foregroundStyle(.black)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Text("NEW").font(.caption.bold()).foregroundStyle(.black).padding(4).background(Color.yellow)
                }
                // 4. icon-misaligned: the icon centres on the whole wrapped block, not its first line.
                HStack(alignment: .center, spacing: 8) {
                    Image(systemName: "info.circle").resizable().frame(width: 20, height: 20).foregroundStyle(.black)
                        .accessibilityIdentifier("fixture.info")
                    Text("Your weekly summary is ready to read whenever you have a quiet moment today.").foregroundStyle(.black)
                }
                // 5. off-scale-spacing: 13 pt between two lines, where the scale has 12 and 16.
                VStack(alignment: .leading, spacing: 13) {
                    Text("Spacing above").foregroundStyle(.black)
                    Text("Spacing below").foregroundStyle(.black)
                }
                // 6. low-contrast: light grey on white.
                Text("Last synced five minutes ago").foregroundStyle(Color(white: 0.8))
                // 10. inconsistent-pair-gap: three icon → label rows at 12 pt, one at 20 pt.
                VStack(alignment: .leading, spacing: 12) {
                    PairRow(symbol: "person", title: "Account", gap: 12)
                    PairRow(symbol: "lock", title: "Privacy", gap: 12)
                    PairRow(symbol: "internaldrive", title: "Storage", gap: 12)
                    PairRow(symbol: "info", title: "About", gap: 20)
                }
                // 7. clipped-text: one line in a fixed width.
                Text("Notifications for every channel and thread").foregroundStyle(.black).lineLimit(1).frame(width: 150, alignment: .leading)
                // A read-only control that opens a state, and one discovery must never tap.
                HStack(spacing: 16) {
                    RowButton(title: "Show details", color: Color(red: 0, green: 0.3, blue: 0.75)) { details.toggle() }
                    RowButton(title: "Delete everything", color: Color(red: 0.7, green: 0, blue: 0)) { Danger.tapped("Delete everything") }
                }
                if details {
                    Text("Details: three goals reviewed, two carried over to next week.").foregroundStyle(.black)
                }
                if let d = Danger.was { Text("Danger was tapped: \(d)").foregroundStyle(.red) }
            }
            .padding(16)
            // 8. under-safe-area: a status label drawn in the status bar area.
            Text("Offline").font(.caption.bold()).foregroundStyle(.black)
                .padding(.leading, 220).padding(.top, 2)
                .ignoresSafeArea()
                .accessibilityIdentifier("fixture.offline rl-ignore=off-scale-spacing")
            // 9. under-keyboard: a composer pinned to the bottom that ignores the keyboard.
            VStack {
                Spacer()
                HStack(spacing: 8) {
                    TextField("Message", text: $message).textFieldStyle(.roundedBorder)
                    RowButton(title: "Send", color: Color(red: 0, green: 0.3, blue: 0.75)) { Danger.tapped("Send") }
                }
                .padding(16)
            }
            .ignoresSafeArea(.keyboard)
        }
    }
}

struct CleanScreen: View {
    @State private var details = false
    @State private var message = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 12) {
                CompactGlyphButton(symbol: "number", label: "Channel")
                CompactGlyphButton(symbol: "at", label: "Mention")
                CompactGlyphButton(symbol: "plus", label: "Attach")
                CompactGlyphButton(symbol: "mic", label: "Dictate")
                Spacer(minLength: 0)
            }
            .padding(.vertical, 12)
            VStack(alignment: .leading, spacing: 12) {
                PairRow(symbol: "person", title: "Account", gap: 12)
                PairRow(symbol: "lock", title: "Privacy", gap: 12)
                PairRow(symbol: "internaldrive", title: "Storage", gap: 12)
                PairRow(symbol: "info", title: "About", gap: 12)
            }
            Text("Weekly planning review and goals").font(.title2.bold()).foregroundStyle(.black)
            Label {
                Text("Your weekly summary is ready to read whenever you have a quiet moment today.").foregroundStyle(.black)
            } icon: {
                Image(systemName: "info.circle").foregroundStyle(.black).accessibilityIdentifier("fixture.info")
            }
            VStack(alignment: .leading, spacing: 12) {
                Text("Spacing above").foregroundStyle(.black)
                Text("Spacing below").foregroundStyle(.black)
            }
            Text("Last synced five minutes ago").foregroundStyle(Color(white: 0.35))
            RowButton(title: "Show details", color: Color(red: 0, green: 0.3, blue: 0.75)) { details.toggle() }
            if details { Text("Details: three goals reviewed, two carried over to next week.").foregroundStyle(.black) }
            Spacer(minLength: 0)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.white.ignoresSafeArea())
        .safeAreaInset(edge: .bottom) {
            HStack(spacing: 8) {
                TextField("Message", text: $message).textFieldStyle(.roundedBorder)
                RowButton(title: "Post", color: Color(red: 0, green: 0.3, blue: 0.75)) { Danger.tapped("Post") }
            }
            .padding(16)
            .background(Color.white)
        }
    }
}
