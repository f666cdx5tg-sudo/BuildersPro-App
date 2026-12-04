import SwiftUI
import WebKit

/// v6.9.65 — Property Scout: open the real listing page (Zillow, Redfin, Realtor.com…) inside the app.
/// Stan sees the same page Safari would show. One tap on "Use this listing" hands the page's data and
/// words to Property Scout, which fills every blank field. The page itself gets no access to BuildersPro.
@MainActor
final class ListingReader: NSObject, ObservableObject, Identifiable {
    let id = UUID()
    let prospectID: String
    let webView: WKWebView
    @Published var loading = true
    @Published var reading = false
    @Published var host = ""
    private let onUse: (String, String) -> Void

    /// Only real-estate sites (same list as the listing-link function).
    static func allowed(_ url: URL) -> Bool {
        guard let s = url.scheme?.lowercased(), s == "https" || s == "http" else { return false }
        let h = url.host?.lowercased() ?? ""
        let sites = ["redf.in", "redfin.com", "zillow.com", "realtor.com", "rdc.link", "trulia.com", "homes.com",
                     "compass.com", "movoto.com", "har.com"]
        if sites.contains(where: { h == $0 || h.hasSuffix("." + $0) }) { return true }
        // share links: realtor.app.link, zillow.app.link, redfin…page.link
        let brands = ["realtor", "rdc", "zillow", "redfin", "homes", "trulia", "compass"]
        if h.hasSuffix(".app.link") || h.hasSuffix(".page.link") {
            let first = h.split(separator: ".").first.map(String.init) ?? ""
            return brands.contains { first.hasPrefix($0) }
        }
        return false
    }

    init(url: URL, prospectID: String, onUse: @escaping (String, String) -> Void) {
        self.prospectID = prospectID
        self.onUse = onUse
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()          // the site remembers him, so its checks don't repeat every time
        cfg.userContentController = WKUserContentController()   // no BuildersPro messages from listing sites
        webView = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        host = Self.short(url)
        webView.load(URLRequest(url: url))
    }

    static func short(_ url: URL?) -> String {
        (url?.host ?? "").replacingOccurrences(of: "www.", with: "")
    }

    /// Reads the page he is looking at: its HTML (the site's own listing data) and the words on screen.
    func use() {
        guard !reading else { return }
        reading = true
        let js = """
        var root = document.querySelector('main') || document.body;
        var t = (root && root.innerText || '');
        if (t.length < 2000 && document.body) t = document.body.innerText || '';
        var h = document.documentElement ? document.documentElement.outerHTML : '';
        return JSON.stringify({ url: location.href, title: document.title, html: h.slice(0, 4000000), text: t.slice(0, 300000) });
        """
        webView.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self else { return }
            self.reading = false
            if case .success(let v) = result, let page = v as? String { self.onUse(self.prospectID, page) }
            else { self.onUse(self.prospectID, "{}") }
        }
    }
}

extension ListingReader: WKNavigationDelegate, WKUIDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let s = navigationAction.request.url?.scheme?.lowercased() ?? ""
        // Stay on the web page: no jumping out to the Zillow / Redfin apps, phone or mail.
        decisionHandler(s == "http" || s == "https" || s == "about" || s == "blob" || s == "data" ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { loading = true }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loading = false
        host = Self.short(webView.url)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { loading = false }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { loading = false }
    /// Links that open a new window open in this same sheet.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url, ["http", "https"].contains(u.scheme?.lowercased() ?? "") {
            webView.load(navigationAction.request)
        }
        return nil
    }
}

/// The sheet: the listing page, Cancel, and one blue "Use this listing" button.
struct ListingSheet: View {
    @ObservedObject var reader: ListingReader
    let close: () -> Void

    private var useButton: some View {
        Button { reader.use() } label: {
            HStack(spacing: 8) {
                if reader.reading { ProgressView().controlSize(.small) }
                else { Image(systemName: "square.and.arrow.down") }
                Text("Use this listing").lineLimit(1).fixedSize()
            }
            .font(.system(size: 16, weight: .heavy))
            .frame(maxWidth: .infinity, minHeight: 44)
        }
        .buttonStyle(.borderedProminent)
        .tint(Color(red: 10 / 255, green: 132 / 255, blue: 1))
        .disabled(reader.reading)
    }

    var body: some View {
        #if os(iOS)
        NavigationStack {
            WebHost(webView: reader.webView)
                .ignoresSafeArea(edges: .bottom)
                .safeAreaInset(edge: .bottom) {
                    VStack(spacing: 4) {
                        useButton
                        Text(reader.loading ? "Loading the listing…" : "Fills only the blank fields")
                            .font(.caption2.weight(.semibold)).foregroundStyle(.secondary).lineLimit(1)
                    }
                    .padding(.horizontal, 14).padding(.top, 8).padding(.bottom, 6)
                    .background(.ultraThinMaterial)
                }
                .navigationTitle(reader.host)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: close) }
                    if reader.loading { ToolbarItem(placement: .primaryAction) { ProgressView() } }
                }
        }
        #else
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Button("Cancel", action: close).keyboardShortcut(.cancelAction)
                Text(reader.host).font(.headline).lineLimit(1)
                if reader.loading { ProgressView().controlSize(.small) }
                Spacer()
                useButton.frame(width: 220).keyboardShortcut(.defaultAction)
            }
            .padding(10)
            Divider()
            WebHost(webView: reader.webView)
        }
        .frame(minWidth: 1000, minHeight: 760)
        #endif
    }
}
