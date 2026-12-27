import SwiftUI
import WebKit
import EventKit
#if os(iOS)
import UIKit
#else
import AppKit
#endif

/// Which web page the frame shows. iPhone/iPad open the field app; the Mac opens the Command Center.
enum BPPage: String {
    case field = "index.html"
    case command = "desktop.html"
}

/// Owns the one web view that holds the live BuildersPro web app, and answers everything
/// the page asks the device for: pop-up windows, alerts, share, save, print, camera and mic.
@MainActor
final class ShellModel: NSObject, ObservableObject {
    static let site = URL(string: "https://f666cdx5tg-sudo.github.io/BuildersPro-App/")!
    static let host = "f666cdx5tg-sudo.github.io"

    let webView: WKWebView
    @Published var popup: WKWebView?
    @Published var listing: ListingReader?      // v6.9.65: Property Scout reads a listing page in the app
    @Published var offline = false

    private(set) var page: BPPage
    private var triedCache = false

    override init() {
        #if os(macOS)
        page = .command
        #else
        page = .field
        #endif

        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()                       // keeps the app's saved data between launches
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
        #if os(iOS)
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.applicationNameForUserAgent = "Mobile/15E148 Safari/604.1 BuildersProShell"
        #else
        cfg.applicationNameForUserAgent = "Version/17.0 Safari/605.1.15 BuildersProShell"
        #endif

        let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        let ucc = WKUserContentController()
        ucc.addUserScript(WKUserScript(source: Bridge.startScript.replacingOccurrences(of: "__VERSION__", with: version).replacingOccurrences(of: "__CAPS__", with: SiteTools.capsJS()),
                                       injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = ucc

        webView = BPWebView(frame: .zero, configuration: cfg)
        super.init()

        ucc.add(WeakHandler(self), name: Bridge.handlerName)
        configure(webView)
        #if DEBUG
        if #available(iOS 16.4, macOS 13.3, *) { webView.isInspectable = true }
        #endif
        load(page)
    }

    private func configure(_ wv: WKWebView) {
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.allowsBackForwardNavigationGestures = false
        wv.underPageBackgroundColor = .black
        #if os(iOS)
        wv.allowsLinkPreview = false                            // press-and-hold stays free for drag and drop
        wv.scrollView.contentInsetAdjustmentBehavior = .never   // the page handles the notch / Dynamic Island itself
        wv.isOpaque = false
        wv.backgroundColor = .black
        wv.scrollView.backgroundColor = .black
        #endif
    }

    // MARK: Loading

    func show(_ p: BPPage) { page = p; load(p) }
    func reload() { load(page) }

    /// Online: always fetch the newest version from GitHub so pushed fixes show up right away.
    /// Offline: fall back to the copy saved from the last successful launch.
    private func load(_ p: BPPage, fromCache: Bool = false) {
        offline = false
        triedCache = fromCache
        // v6.9.76: the beta copy lives in /beta and keeps its own data; picked from the app's menu
        let beta = UserDefaults.standard.bool(forKey: "bpBetaChannel")
        var url = Self.site.appendingPathComponent((beta ? "beta/" : "") + p.rawValue)
        // v6.3.1: a URL the cache has never seen, so a launch always gets the newest published version
        // (GitHub Pages lets copies sit for up to 10 minutes). Offline still opens the saved copy.
        if !fromCache, var c = URLComponents(url: url, resolvingAgainstBaseURL: false) {
            c.queryItems = [URLQueryItem(name: "t", value: String(Int(Date().timeIntervalSince1970)))]
            url = c.url ?? url
        }
        // v6.9.95: the saved copy is filed under the exact address it was opened with (the ?t= above), so offline
        // has to ask for that same address. Asking for the plain one never found it.
        let saved = UserDefaults.standard.string(forKey: Self.savedKey(p, beta: beta)).flatMap { URL(string: $0) }
        if fromCache, let saved { url = saved }
        let req = URLRequest(url: url,
                             cachePolicy: fromCache ? .returnCacheDataDontLoad : .reloadIgnoringLocalCacheData,
                             timeoutInterval: fromCache ? 10 : (saved == nil ? 20 : 8))   // weak signal: open the saved copy sooner
        webView.load(req)
    }

    private static func savedKey(_ p: BPPage, beta: Bool) -> String { "bpSavedURL." + (beta ? "beta." : "live.") + p.rawValue }

    /// v6.9.95 — remember the address of each page that opened all the way, for the next time there is no signal.
    private func rememberSaved(_ url: URL?) {
        guard let url, url.host == Self.host, let p = BPPage(rawValue: url.lastPathComponent) else { return }
        UserDefaults.standard.set(url.absoluteString, forKey: Self.savedKey(p, beta: url.path.contains("/beta/")))
    }

    /// No signal, or it dropped part way: open the saved copy of the same page that failed. (On an iPad set to the
    /// Command Center the field page sends you on to desktop.html; going back to the field page would loop.)
    private func openSaved(after error: Error) {
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return }
        if ns.domain == "WebKitErrorDomain" { return }          // a link handed to Safari or a download, not a lost signal
        let failed = (ns.userInfo[NSURLErrorFailingURLErrorKey] as? URL).flatMap { BPPage(rawValue: $0.lastPathComponent) }
        if !triedCache { load(failed ?? page, fromCache: true) } else { offline = true }
    }

    func closePopup() { popup = nil }

    /// v6.9.65 — Property Scout asks to open a listing (Zillow, Redfin, Realtor.com…) so it can read it.
    func openListing(_ body: [String: Any]) {
        guard let raw = body["url"] as? String, let url = URL(string: raw), ListingReader.allowed(url),
              let pid = body["id"] as? String, !pid.isEmpty else { return }
        listing = ListingReader(url: url, prospectID: pid) { [weak self] id, page in
            guard let self else { return }
            self.listing = nil
            self.webView.callAsyncJavaScript("return window.bpScoutFromPage ? window.bpScoutFromPage(id, page) : 0",
                                             arguments: ["id": id, "page": page], in: nil, in: .page, completionHandler: nil)
        }
    }

    func closeListing() { listing = nil }

    /// v6.6.4 — the app is going to the background: ask the page to save (both copies + iCloud)
    /// and keep the app awake until it says it's done, or 10 seconds at most.
    func saveBeforeLeaving() {
        #if os(iOS)
        var task: UIBackgroundTaskIdentifier = .invalid
        let finish = { if task != .invalid { UIApplication.shared.endBackgroundTask(task); task = .invalid } }
        task = UIApplication.shared.beginBackgroundTask(withName: "bp-save", expirationHandler: finish)
        DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: finish)
        #else
        let finish = {}
        #endif
        webView.callAsyncJavaScript("if (window.bpLeaveSave) { window.bpLeaveSave(); } if (window.bpSaveNow) { await window.bpSaveNow('leave'); } return true;",
                                    arguments: [:], in: nil, in: .page) { _ in finish() }
    }

    // MARK: Messages from the page

    func handle(_ message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let kind = body["kind"] as? String else { return }
        let source = message.webView ?? webView
        switch kind {
        case "channel":
            // v6.9.76: open the beta copy (or go back to the live app) inside the BuildersPro app
            let beta = (body["beta"] as? Bool) ?? false
            UserDefaults.standard.set(beta, forKey: "bpBetaChannel")
            reload()
        case "print":
            printPage(source)
        case "share", "save":
            let files = writeFiles(body["files"] as? [[String: Any]] ?? [])
            let text = body["text"] as? String ?? ""
            deliver(files: files, text: text, save: kind == "save", from: source)
        case "calendarSync":
            let evs = body["events"] as? [[String: Any]] ?? []
            CalendarSync.shared.sync(evs) { [weak self] js in self?.webView.evaluateJavaScript(js) }
        case "ai", "aiKeySet", "aiKeyClear", "aiKeyStatus":
            aiMessage(kind, body)
        case "drivePut", "driveGet", "driveList":
            driveMessage(kind, body)
        case "haptic":
            #if os(iOS)
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            #endif
        case "measure", "roomScan", "cornerScan", "roomShare3D", "roomView3D":
            siteTool(kind, body)
        case "rentStatements":
            // v6.9.23: statements for the Shortcuts app ("Get Rent Statements"); reply with what Shortcuts already sent
            RentStatementStore.save(body["items"] as? [[String: Any]] ?? [])
            webView.evaluateJavaScript("window.bpRentNativeSent && window.bpRentNativeSent(\(RentStatementStore.sentJSON()))")
        case "listingOpen":
            openListing(body)
        case "backupBegin", "backupChunk", "backupEnd":
            DailyBackup.shared.handle(kind, body, reply: { [weak self] js in self?.webView.evaluateJavaScript(js) })
        default:
            break
        }
    }

    private func writeFiles(_ list: [[String: Any]]) -> [URL] {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("bp-share-\(UUID().uuidString)", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var out: [URL] = []
        for f in list {
            guard let b64 = f["b64"] as? String, let data = Data(base64Encoded: b64) else { continue }
            var name = (f["name"] as? String) ?? "file"
            name = name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
            if name.isEmpty { name = "file" }
            let url = dir.appendingPathComponent(name)
            if (try? data.write(to: url)) != nil { out.append(url) }
        }
        return out
    }

    static func isExternalScheme(_ url: URL) -> Bool {
        ["mailto", "tel", "sms", "facetime", "maps", "itms-apps"].contains(url.scheme?.lowercased() ?? "")
    }

    /// Sign-in pages that must stay inside the app because they report back to the page that opened them.
    static func staysInApp(_ url: URL) -> Bool {
        let h = url.host?.lowercased() ?? ""
        if h == host { return true }
        return ["apple.com", "icloud.com", "apple-cloudkit.com", "accounts.google.com"]
            .contains { h == $0 || h.hasSuffix("." + $0) }
    }

    func openExternal(_ url: URL) {
        #if os(iOS)
        UIApplication.shared.open(url)
        #else
        NSWorkspace.shared.open(url)
        #endif
    }

    // MARK: Share, save, print — iPhone / iPad

    #if os(iOS)
    func topViewController() -> UIViewController? {
        let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
        var vc = (windows.first { $0.isKeyWindow } ?? windows.first)?.rootViewController
        while let next = vc?.presentedViewController, !next.isBeingDismissed { vc = next }
        return vc
    }

    private func deliver(files: [URL], text: String, save: Bool, from source: WKWebView) {
        var items: [Any] = files
        if !text.isEmpty { items.append(text) }
        guard !items.isEmpty, let vc = topViewController() else { return }
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        if let pop = sheet.popoverPresentationController {           // iPad needs an anchor
            pop.sourceView = source
            pop.sourceRect = CGRect(x: source.bounds.midX, y: source.bounds.midY, width: 1, height: 1)
            pop.permittedArrowDirections = []
        }
        vc.present(sheet, animated: true)
    }

    func printPage(_ source: WKWebView) {
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = source.title ?? "BuildersPro"
        let pc = UIPrintInteractionController.shared
        pc.printInfo = info
        pc.printFormatter = source.viewPrintFormatter()
        pc.present(animated: true, completionHandler: nil)
    }

    fileprivate func alert(_ message: String, buttons: [(String, UIAlertAction.Style)], field: String? = nil,
                           done: @escaping (Int, String?) -> Void) {
        // A pop-up that can't be shown must still answer, or the page waits forever (freeze).
        guard let vc = topViewController(), vc.view.window != nil, vc.presentedViewController == nil else {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
                guard let self, let vc = self.topViewController(), vc.view.window != nil,
                      vc.presentedViewController == nil else { done(-1, nil); return }
                self.present(message, buttons: buttons, field: field, on: vc, done: done)
            }
            return
        }
        present(message, buttons: buttons, field: field, on: vc, done: done)
    }

    fileprivate func present(_ message: String, buttons: [(String, UIAlertAction.Style)], field: String?,
                             on vc: UIViewController, done: @escaping (Int, String?) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        if let field { a.addTextField { $0.text = field } }
        for (i, b) in buttons.enumerated() {
            a.addAction(UIAlertAction(title: b.0, style: b.1) { _ in done(i, a.textFields?.first?.text) })
        }
        vc.present(a, animated: true)
    }
    #endif

    // MARK: Share, save, print — Mac

    #if os(macOS)
    private func deliver(files: [URL], text: String, save: Bool, from source: WKWebView) {
        if save || (files.count == 1 && text.isEmpty) {
            for f in files {
                let panel = NSSavePanel()
                panel.nameFieldStringValue = f.lastPathComponent
                panel.canCreateDirectories = true
                if panel.runModal() == .OK, let dest = panel.url {
                    try? FileManager.default.removeItem(at: dest)
                    try? FileManager.default.copyItem(at: f, to: dest)
                }
            }
            return
        }
        var items: [Any] = files
        if !text.isEmpty { items.append(text) }
        guard !items.isEmpty else { return }
        NSSharingServicePicker(items: items)
            .show(relativeTo: NSRect(x: source.bounds.midX, y: source.bounds.midY, width: 1, height: 1),
                  of: source, preferredEdge: .minY)
    }

    func printPage(_ source: WKWebView) {
        let info = NSPrintInfo.shared
        let op = source.printOperation(with: info)
        op.view?.frame = source.bounds        // without this the pages come out blank
        if let w = source.window {
            op.runModal(for: w, delegate: nil, didRun: nil, contextInfo: nil)
        } else {
            op.run()
        }
    }
    #endif
}

// MARK: - Page loading and links

extension ShellModel: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.allow); return }
        if Self.isExternalScheme(url) { openExternal(url); decisionHandler(.cancel); return }
        let scheme = url.scheme?.lowercased() ?? ""
        // Pop-up windows (sign-in, reports) and anything inside frames go wherever they need to.
        if webView !== self.webView || navigationAction.targetFrame?.isMainFrame != true || scheme != "http" && scheme != "https" {
            decisionHandler(.allow); return
        }
        if Self.staysInApp(url) { decisionHandler(.allow); return }
        // Any other website the app links to opens in Safari, so the app itself never gets lost.
        openExternal(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView === self.webView { offline = false; triedCache = false; rememberSaved(webView.url) }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard webView === self.webView else { return }
        openSaved(after: error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        guard webView === self.webView else { return }
        openSaved(after: error)
    }

    /// iOS sometimes ends a web view's process while the app sits in the background — reload instead of a blank screen.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === self.webView { reload() } else { closePopup() }
    }
}

// MARK: - Pop-ups, alerts, camera, file picker

extension ShellModel: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if Self.isExternalScheme(url) { openExternal(url); return nil }
            let s = url.scheme?.lowercased() ?? ""
            if (s == "http" || s == "https") && !Self.staysInApp(url) { openExternal(url); return nil }
        }
        let pop = WKWebView(frame: .zero, configuration: configuration)
        configure(pop)
        popup = pop
        return pop
    }

    func webViewDidClose(_ webView: WKWebView) {
        if webView === popup { closePopup() }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(.grant)   // iOS / macOS still ask you once for camera and microphone access
    }

    #if os(iOS)
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        alert(message, buttons: [("OK", .default)]) { _, _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        alert(message, buttons: [("Cancel", .cancel), ("OK", .default)]) { i, _ in completionHandler(i == 1) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        alert(prompt, buttons: [("Cancel", .cancel), ("OK", .default)], field: defaultText ?? "") { i, text in
            completionHandler(i == 1 ? (text ?? "") : nil)
        }
    }
    #else
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK")
        a.runModal(); completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = message
        a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        completionHandler(a.runModal() == .alertFirstButtonReturn)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let a = NSAlert(); a.messageText = prompt
        a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        field.stringValue = defaultText ?? ""
        a.accessoryView = field
        completionHandler(a.runModal() == .alertFirstButtonReturn ? field.stringValue : nil)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel()
        p.allowsMultipleSelection = parameters.allowsMultipleSelection
        p.canChooseDirectories = parameters.allowsDirectories
        p.canChooseFiles = true
        p.begin { r in completionHandler(r == .OK ? p.urls : nil) }
    }
    #endif
}

/// Keeps the page's message channel from holding the app's web model alive forever.
@MainActor
final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: ShellModel?
    init(_ target: ShellModel) { self.target = target }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.handle(message)
    }
}


// MARK: Daily backup file (v6.1.15)

/// The page streams a full backup (records + every photo) in pieces; this writes it to
/// iCloud Drive › BuildersPro › Backups (or, if iCloud Drive is off, Files › On My iPhone ›
/// BuildersPro › Backups) and keeps the newest 30. The same JSON the Restore button reads.
final class DailyBackup {
    static let shared = DailyBackup()
    static let containerID = "iCloud.com.stanleyrobinson.builderspro"
    private let q = DispatchQueue(label: "bp.backup")
    private var fh: FileHandle?
    private var tmp: URL?
    private var name = ""
    private var bytes = 0

    func handle(_ kind: String, _ body: [String: Any], reply: @escaping @MainActor (String) -> Void) {
        q.async { [self] in
            switch kind {
            case "backupBegin":
                try? fh?.close()
                name = ((body["name"] as? String) ?? "builderspro-backup.json")
                    .replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
                let t = FileManager.default.temporaryDirectory.appendingPathComponent("bp-backup-\(UUID().uuidString).json")
                FileManager.default.createFile(atPath: t.path, contents: nil)
                tmp = t; bytes = 0
                fh = try? FileHandle(forWritingTo: t)
            case "backupChunk":
                if let s = body["text"] as? String, let d = s.data(using: .utf8) {
                    fh?.write(d); bytes += d.count
                }
            default: // backupEnd
                try? fh?.close(); fh = nil
                let result = finish()
                let js = "window.bpBackupDone && window.bpBackupDone(" + result + ")"
                Task { @MainActor in reply(js) }
            }
        }
    }

    private func folder() -> (URL, String)? {
        let fm = FileManager.default
        if let c = fm.url(forUbiquityContainerIdentifier: Self.containerID) {
            let d = c.appendingPathComponent("Documents/Backups", isDirectory: true)
            if (try? fm.createDirectory(at: d, withIntermediateDirectories: true)) != nil { return (d, "iCloud Drive › BuildersPro › Backups") }
        }
        if let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first {
            let d = docs.appendingPathComponent("Backups", isDirectory: true)
            if (try? fm.createDirectory(at: d, withIntermediateDirectories: true)) != nil {
                #if os(iOS)
                return (d, "Files › On My iPhone › BuildersPro › Backups")
                #else
                return (d, d.path)
                #endif
            }
        }
        return nil
    }

    private func finish() -> String {
        let fm = FileManager.default
        guard let t = tmp, bytes > 0, let f = folder() else {
            return "{ok:false,err:'could not create the backup folder'}"
        }
        let dir = f.0, label = f.1
        let dest = dir.appendingPathComponent(name)
        try? fm.removeItem(at: dest)
        do { try fm.moveItem(at: t, to: dest) } catch {
            return "{ok:false,err:" + Self.js(error.localizedDescription) + "}"
        }
        // keep the newest 30
        if let all = try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey]) {
            let files = all.filter { $0.pathExtension == "json" }.sorted {
                let a = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                let b = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                return a > b
            }
            for old in files.dropFirst(30) { try? fm.removeItem(at: old) }
        }
        return "{ok:true,where:" + Self.js(label) + ",name:" + Self.js(name) + ",bytes:\(bytes)}"
    }

    static func js(_ s: String) -> String {
        let d = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        let a = String(data: d, encoding: .utf8) ?? "[\"\"]"
        return String(a.dropFirst().dropLast())
    }
}


// MARK: Calendar (v6.1.16)

/// Keeps a calendar called "BuildersPro" in the phone's own Calendar app matching the
/// app's appointments. It lives in the iCloud account when there is one, so it shows on
/// the Mac and iPad too. One way: BuildersPro → Calendar. Only events this app made
/// (marked with its id) are ever changed or removed; nothing else in Calendar is touched.
@MainActor
final class CalendarSync {
    static let shared = CalendarSync()
    private let store = EKEventStore()
    private let tag = "builderspro://appt/"

    func sync(_ events: [[String: Any]], reply: @escaping @MainActor (String) -> Void) {
        Task { @MainActor in
            let granted: Bool
            do {
                if #available(iOS 17.0, macOS 14.0, *) { granted = try await store.requestFullAccessToEvents() }
                else { granted = try await store.requestAccess(to: .event) }
            } catch { granted = false }
            guard granted else { reply("window.bpCalDone && bpCalDone({ok:false,err:'Calendar access is off. Turn it on in Settings › BuildersPro › Calendars.'})"); return }
            guard let cal = calendar() else { reply("window.bpCalDone && bpCalDone({ok:false,err:'Could not create the BuildersPro calendar.'})"); return }

            let start = Date().addingTimeInterval(-400 * 86400), end = Date().addingTimeInterval(800 * 86400)
            let existing = store.events(matching: store.predicateForEvents(withStart: start, end: end, calendars: [cal]))
            var byId: [String: EKEvent] = [:]
            for e in existing { if let u = e.url?.absoluteString, u.hasPrefix(tag) { let k = String(u.dropFirst(tag.count)); byId[k.removingPercentEncoding ?? k] = e } }

            let iso = ISO8601DateFormatter()
            let day = DateFormatter(); day.dateFormat = "yyyy-MM-dd"; day.timeZone = .current
            var seen = Set<String>(), added = 0, changed = 0, removed = 0
            for ev in events {
                guard let id = ev["id"] as? String, !id.isEmpty else { continue }
                let allDay = (ev["allDay"] as? Bool) ?? true
                var s: Date?, f: Date?
                if allDay, let d = ev["date"] as? String, let dd = day.date(from: d) { s = dd; f = dd.addingTimeInterval(86400 - 1) }
                else if let a = ev["start"] as? String, let b = ev["end"] as? String { s = iso.date(from: a); f = iso.date(from: b) }
                guard let st = s, let en = f else { continue }
                seen.insert(id)
                let e = byId[id] ?? EKEvent(eventStore: store)
                let isNew = byId[id] == nil
                let title = (ev["title"] as? String) ?? "Appointment"
                let loc = (ev["location"] as? String) ?? ""
                let notes = (ev["notes"] as? String) ?? ""
                if !isNew && e.title == title && e.startDate == st && e.endDate == en && e.isAllDay == allDay
                    && (e.location ?? "") == loc && (e.notes ?? "") == notes { continue }
                e.calendar = cal; e.title = title; e.startDate = st; e.endDate = en; e.isAllDay = allDay
                e.location = loc.isEmpty ? nil : loc; e.notes = notes.isEmpty ? nil : notes
                e.url = URL(string: tag + (id.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? id))
                if (try? store.save(e, span: .thisEvent, commit: false)) != nil { if isNew { added += 1 } else { changed += 1 } }
            }
            for (id, e) in byId where !seen.contains(id) {
                if (try? store.remove(e, span: .thisEvent, commit: false)) != nil { removed += 1 }
            }
            try? store.commit()
            let where_ = cal.source.sourceType == .calDAV ? "iCloud" : "this device"
            reply("window.bpCalDone && bpCalDone({ok:true,total:\(seen.count),added:\(added),changed:\(changed),removed:\(removed),where:'\(where_)'})")
        }
    }

    private func calendar() -> EKCalendar? {
        let key = "bp_calendar_id"
        if let id = UserDefaults.standard.string(forKey: key), let c = store.calendar(withIdentifier: id) { return c }
        if let c = store.calendars(for: .event).first(where: { $0.title == "BuildersPro" && $0.allowsContentModifications }) {
            UserDefaults.standard.set(c.calendarIdentifier, forKey: key); return c
        }
        let c = EKCalendar(for: .event, eventStore: store)
        c.title = "BuildersPro"
        #if os(iOS)
        c.cgColor = UIColor(red: 0.04, green: 0.52, blue: 1.0, alpha: 1).cgColor
        #else
        c.color = NSColor(red: 0.04, green: 0.52, blue: 1.0, alpha: 1)
        #endif
        let icloud = store.sources.first { $0.sourceType == .calDAV && $0.title.lowercased().contains("icloud") }
        let src = icloud ?? store.defaultCalendarForNewEvents?.source ?? store.sources.first { $0.sourceType == .local }
        guard let s = src else { return nil }
        c.source = s
        do { try store.saveCalendar(c, commit: true) } catch { return nil }
        UserDefaults.standard.set(c.calendarIdentifier, forKey: key)
        return c
    }
}

/// The app's web view. On the Mac, a trackpad pinch never reaches the page on its own
/// (WKWebView keeps it for page magnification, which is off), so it is handed to the
/// photo viewer's zoom (window.bpPhotoPinch, v6.1.18). iPhone/iPad pinch reaches the page directly.
final class BPWebView: WKWebView {
    #if os(macOS)
    override func magnify(with event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        let y = isFlipped ? p.y : bounds.height - p.y
        let scale = max(0.2, 1 + event.magnification)
        evaluateJavaScript("window.bpPhotoPinch ? window.bpPhotoPinch(\(scale), \(p.x), \(y)) : false", completionHandler: nil)
    }
    #endif
}

// MARK: - iCloud Drive sync (v6.7.0)

/// v6.7.0 — iCloud sync with no sign-in box. Uses the Apple ID already signed in on this
/// iPhone / iPad / Mac (iCloud Drive), through the app's own iCloud folder:
///   iCloud › BuildersPro › Sync › state-<device>.json   (each device writes only its own)
///   iCloud › BuildersPro › Sync › p › <photo>.txt        (each photo once, shared by all)
/// The page asks; this file reads and writes; iCloud moves the files between devices.
enum DriveSync {
    static let q = DispatchQueue(label: "bp.drive", qos: .userInitiated)

    static func root() -> URL? {
        guard let c = FileManager.default.url(forUbiquityContainerIdentifier: DailyBackup.containerID) else { return nil }
        let d = c.appendingPathComponent("Documents/Sync", isDirectory: true)
        try? FileManager.default.createDirectory(at: d.appendingPathComponent("p", isDirectory: true), withIntermediateDirectories: true)
        return d
    }

    /// Names come from the page: keep them to plain file names inside the Sync folder.
    static func safe(_ name: String) -> String? {
        let ok = name.range(of: "^(p/)?[A-Za-z0-9._:-]{1,160}$", options: .regularExpression) != nil
        return ok && !name.contains("..") ? name.replacingOccurrences(of: ":", with: "_") : nil
    }

    static func write(_ name: String, _ text: String) -> Bool {
        guard let r = root(), let n = safe(name) else { return false }
        let url = r.appendingPathComponent(n)
        var ok = false, err: NSError?
        NSFileCoordinator().coordinate(writingItemAt: url, options: .forReplacing, error: &err) { u in
            ok = (try? Data(text.utf8).write(to: u, options: .atomic)) != nil
        }
        return ok && err == nil
    }

    /// 6.9.28: true only when this device holds iCloud's newest copy of the file. A file iCloud is still
    /// updating reads as its OLD copy, and saving over that brought deleted items back (Nov 2026 sync test).
    static func isCurrent(_ url: URL) -> Bool {
        var u = url
        u.removeAllCachedResourceValues()
        guard let v = try? u.resourceValues(forKeys: [.isUbiquitousItemKey, .ubiquitousItemDownloadingStatusKey]) else { return true }
        if v.isUbiquitousItem != true { return true }
        return v.ubiquitousItemDownloadingStatus == .current
    }

    static func read(_ name: String) -> String? {
        guard let r = root(), let n = safe(name) else { return nil }
        let url = r.appendingPathComponent(n)
        try? FileManager.default.startDownloadingUbiquitousItem(at: url)
        if !isCurrent(url) {
            // a state file gets up to 3 seconds to finish arriving; otherwise the page waits and tries again
            var tries = n.hasPrefix("state-") ? 15 : 0
            while tries > 0 && !isCurrent(url) { Thread.sleep(forTimeInterval: 0.2); tries -= 1 }
            if !isCurrent(url) { return nil }
        }
        var out: String?, err: NSError?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &err) { u in
            if let d = try? Data(contentsOf: u) { out = String(data: d, encoding: .utf8) }
        }
        return out
    }

    /// Every device's state file with its time, plus which photos exist. Asks iCloud to download what isn't here yet.
    static func list() -> [String: Any] {
        guard let r = root() else { return ["ok": false, "err": "iCloud Drive is off on this device. Turn it on in Settings › your name › iCloud › iCloud Drive."] }
        let fm = FileManager.default
        var states: [[String: Any]] = []
        let items = (try? fm.contentsOfDirectory(at: r, includingPropertiesForKeys: [.contentModificationDateKey], options: [])) ?? []
        for u in items {
            var name = u.lastPathComponent
            if name.hasPrefix(".") && name.hasSuffix(".icloud") {   // not downloaded yet
                try? fm.startDownloadingUbiquitousItem(at: u)
                name = String(name.dropFirst().dropLast(7))
                states.append(["name": name, "at": 0, "pending": true]); continue
            }
            guard name.hasPrefix("state-") && name.hasSuffix(".json") else { continue }
            if !isCurrent(u) {                                      // 6.9.28: a newer copy is still on its way
                try? fm.startDownloadingUbiquitousItem(at: u)
                states.append(["name": name, "at": 0, "pending": true]); continue
            }
            let t = (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate)?.timeIntervalSince1970 ?? 0
            states.append(["name": name, "at": t * 1000])
        }
        var photos: [String] = []
        let pdir = r.appendingPathComponent("p", isDirectory: true)
        for u in (try? fm.contentsOfDirectory(at: pdir, includingPropertiesForKeys: nil, options: [])) ?? [] {
            var n = u.lastPathComponent
            if n.hasPrefix(".") && n.hasSuffix(".icloud") { n = String(n.dropFirst().dropLast(7)) }
            if n.hasSuffix(".txt") { photos.append(String(n.dropLast(4))) }
        }
        return ["ok": true, "states": states, "photos": photos]
    }
}

extension ShellModel {
    func driveMessage(_ kind: String, _ body: [String: Any]) {
        let id = (body["id"] as? String) ?? ""
        let reply: (String) -> Void = { [weak self] js in Task { @MainActor in self?.webView.evaluateJavaScript(js) } }
        DriveSync.q.async {
            var res: [String: Any]
            switch kind {
            case "drivePut":
                let ok = DriveSync.write((body["name"] as? String) ?? "", (body["text"] as? String) ?? "")
                res = ["ok": ok]
            case "driveGet":
                if let t = DriveSync.read((body["name"] as? String) ?? "") { res = ["ok": true, "text": t] }
                else { res = ["ok": false, "err": "not downloaded yet"] }
            default: // driveList
                res = DriveSync.list()
            }
            reply("window.bpDriveDone && bpDriveDone(" + DailyBackup.js(id) + "," + SiteTools.json(res) + ")")
        }
    }
}
