import Foundation

/// Read-only state discovery. ResponsiveLint taps a control only when nothing about it suggests that tapping
/// sends, deletes, buys, changes a setting or signs in or out. It never types, never toggles switches or moves
/// sliders, never answers alerts and never follows links out of the app. Controls (or their containers) whose
/// accessibilityIdentifier contains "rl-never" are skipped too.
public enum Safety {
    /// Roles it may tap to open something (a tab, a row, a button that shows more).
    public static let tapRoles: Set<String> = ["button", "tab", "cell", "segment"]
    /// Roles it may focus (one tap, no typing) to see the keyboard.
    public static let focusRoles: Set<String> = ["textField", "searchField", "textView"]

    /// Words in a label or identifier that mean "do not tap". Matched as whole words, case-insensitively.
    public static let denyWords: [String] = [
        "send", "post", "publish", "submit", "share", "save", "delete", "remove", "erase", "clear", "reset", "trash", "discard", "archive",
        "pay", "buy", "purchase", "order", "checkout", "subscribe", "unsubscribe", "donate", "tip", "transfer", "withdraw", "deposit",
        "sign", "log", "logout", "login", "signout", "signin", "register", "account", "password", "verify",
        "confirm", "approve", "reject", "accept", "decline", "allow", "deny", "grant", "revoke", "block", "unblock", "report", "mute", "unmute",
        "leave", "kick", "ban", "invite", "join", "follow", "unfollow", "like", "react", "vote", "rsvp",
        "call", "dial", "email", "message", "reply", "forward", "upload", "download", "install", "update", "sync", "refresh", "retry",
        "record", "camera", "photo", "microphone", "dictate", "dictation", "mic", "location",
        "new", "create", "add", "compose", "edit", "rename", "move", "copy", "duplicate", "pin", "unpin", "star", "bookmark", "mark", "flag",
        "enable", "disable", "turn", "toggle", "on", "off",
        "start", "stop", "end", "finish", "close", "cancel", "undo", "redo", "done", "apply", "use",
    ]

    private static let pattern: NSRegularExpression = {
        let words = denyWords.map(NSRegularExpression.escapedPattern(for:)).joined(separator: "|")
        return try! NSRegularExpression(pattern: "(^|[^a-z])(" + words + ")([^a-z]|$)", options: [.caseInsensitive])
    }()

    /// Splits camelCase and dotted names so "deleteButton" and "composer.send" are read as words.
    static func words(_ s: String) -> String {
        var out = ""
        var prevLower = false
        for ch in s {
            if ch.isUppercase && prevLower { out.append(" ") }
            out.append(ch.isLetter || ch.isNumber ? ch : " ")
            prevLower = ch.isLowercase
        }
        return out.lowercased()
    }

    public static func denied(_ s: String) -> Bool {
        let w = words(s)
        return pattern.firstMatch(in: w, range: NSRange(w.startIndex..., in: w)) != nil
    }

    public enum Action: String, Sendable { case tap, focus }

    /// Whether to tap or focus this control in discovery, and why not if not.
    public static func decide(role: String, label: String, identifier: String, never: Bool,
                              neverTap: [String] = [], onlyTap: [String]? = nil, focusFields: Bool = true) -> (Action?, String) {
        if never || identifier.contains("rl-never") { return (nil, "marked rl-never") }
        let id = Builder.markers(identifier).id
        func listed(_ list: [String]) -> Bool {
            list.contains(label) || (!identifier.isEmpty && list.contains(identifier)) || (!id.isEmpty && list.contains(id))
        }
        if listed(neverTap) { return (nil, "listed in neverTap") }
        if let only = onlyTap, !listed(only) { return (nil, "not in onlyTap") }
        if focusRoles.contains(role) { return focusFields ? (.focus, "a text field: focus only, no typing") : (nil, "focusFields is off") }
        guard tapRoles.contains(role) else { return (nil, "role \(role) is not tapped") }
        let name = label.isEmpty ? identifier : label
        if name.trimmingCharacters(in: .whitespaces).isEmpty { return (nil, "no label to judge it by") }
        if denied(label) || denied(identifier) { return (nil, "its name suggests it changes something") }
        return (.tap, "read-only")
    }

    /// Include excluded controls in the count. Otherwise a duplicate could inherit a permitted tap.
    public static func resolve(_ wanted: RLNode, in tree: [Builder.Placed], neverTap: [String] = [],
                               onlyTap: [String]? = nil, focusFields: Bool = true) -> (Action?, String) {
        let matches = tree.filter {
            $0.node.role == wanted.role && $0.node.identifier == wanted.identifier && $0.node.label == wanted.label
        }
        guard matches.count == 1, let p = matches.first else {
            return (nil, matches.isEmpty ? "control changed or missing" : "ambiguous control")
        }
        guard p.node.enabled else { return (nil, "disabled") }
        if p.node.role == "cell" && tree.contains(where: {
            $0.within.contains(p.key) && ["switch", "toggle", "slider", "stepper"].contains($0.node.role)
        }) { return (nil, "row changes a setting") }
        return decide(role: p.node.role, label: p.node.label, identifier: p.node.identifier, never: p.never,
                      neverTap: neverTap, onlyTap: onlyTap, focusFields: focusFields)
    }
}
