import UIKit
import WebKit
import Capacitor
import AVFoundation
import LocalAuthentication
import UserNotifications

final class BrowserTab {
    let id = UUID()
    let webView: WKWebView
    let isPrivate: Bool
    var title: String
    var urlString: String
    var desktopMode: Bool = false
    var darkMode: Bool = false
    var readerMode: Bool = false
    var zoomScale: Double = 1.0

    init(webView: WKWebView, isPrivate: Bool, initialURL: URL) {
        self.webView = webView
        self.isPrivate = isPrivate
        self.title = initialURL.host ?? "Nova Aba"
        self.urlString = initialURL.absoluteString
    }
}

final class UbuntuWebBrowserViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, UITextFieldDelegate {
    private let initialURL: URL
    var onFileDownloaded: ((String, String, String, Int) -> Void)?
    var onInstallWebApp: ((String, String) -> Void)?
    var onBookmarkPage: ((String, String) -> Void)?

    private let savedTabsKey = "ubuntu_browser_saved_tabs_v1"
    private var tabs: [BrowserTab] = []
    private var activeTabIndex: Int = 0
    private var adBlockEnabled: Bool = true
    private var adBlockRuleList: WKContentRuleList?
    private var observedWebView: WKWebView?
    private var downloadsMeta: [ObjectIdentifier: (destUrl: URL, fileName: String, mimeType: String)] = [:]

    private let headerBackdrop = UIView()
    private let topBar = UIView()
    private let tabScroll = UIScrollView()
    private let tabStack = UIStackView()
    private let toolsBar = UIScrollView()
    private let toolsStack = UIStackView()
    private let webContainer = UIView()
    private let urlField = UITextField()
    private let progressBar = UIProgressView(progressViewStyle: .bar)

    private var pcButton: UIButton!
    private var adButton: UIButton!
    private var darkButton: UIButton!
    private var readerButton: UIButton!

    private let readerModeScript = """
    (function(){
      var id='__ubuntu_reader_overlay';
      var old=document.getElementById(id);
      if(old){ old.remove(); return; }
      var root=document.querySelector('article')||document.querySelector('main')||document.body;
      var paras=Array.from(root.querySelectorAll('h1,h2,h3,p,li')).map(function(el){
        var t=(el.innerText||'').trim();
        if(!t||t.length<2)return '';
        var tag=el.tagName.toLowerCase();
        if(tag==='h1'||tag==='h2'||tag==='h3') return '<'+tag+' style="margin:14px 0 8px;color:#fff;">'+t.replace(/</g,'&lt;')+'</'+tag+'>';
        return '<p style="margin:0 0 12px;">'+t.replace(/</g,'&lt;')+'</p>';
      }).filter(Boolean).join('');
      var div=document.createElement('div');
      div.id=id;
      div.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#1a1816;color:#f2e9dc;overflow-y:auto;padding:24px 20px 60px;font-family:Georgia,serif;font-size:18px;line-height:1.65;';
      div.innerHTML='<div style="max-width:680px;margin:0 auto;"><h1 style="font-size:24px;margin-bottom:16px;color:#fff;">'+(document.title||'Modo Leitura')+'</h1>'+(paras||'<p>Texto principal não encontrado nesta página.</p>')+'</div>';
      document.body.appendChild(div);
    })();
    """

    private let desktopUserAgent =
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    private let darkCssScript = """
    (function(){
      var id='__ubuntu_dark_css';
      var el=document.getElementById(id);
      if(!el){
        el=document.createElement('style');
        el.id=id;
        el.textContent='html{filter:invert(0.92) hue-rotate(180deg)!important;background:#111!important;}img,video,picture,svg,canvas{filter:invert(1) hue-rotate(180deg)!important;}';
        (document.head||document.documentElement).appendChild(el);
      }
    })();
    """

    private let removeDarkCssScript = """
    (function(){
      var el=document.getElementById('__ubuntu_dark_css');
      if(el) el.remove();
    })();
    """

    init(url: URL) {
        self.initialURL = url
        super.init(nibName: nil, bundle: nil)
        self.modalPresentationStyle = .fullScreen
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    deinit {
        detachProgressObserver()
    }

    override var prefersStatusBarHidden: Bool {
        true
    }

    override var prefersHomeIndicatorAutoHidden: Bool {
        true
    }

    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
        [.top, .bottom]
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        .lightContent
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.09, green: 0.09, blue: 0.12, alpha: 1.0)

        headerBackdrop.translatesAutoresizingMaskIntoConstraints = false
        headerBackdrop.backgroundColor = UIColor(red: 0.12, green: 0.12, blue: 0.16, alpha: 1.0)
        view.addSubview(headerBackdrop)

        topBar.translatesAutoresizingMaskIntoConstraints = false
        topBar.backgroundColor = UIColor(red: 0.13, green: 0.13, blue: 0.17, alpha: 1.0)
        view.addSubview(topBar)

        let backBtn = makeNavButton(title: "←", action: #selector(goBackTapped))
        let fwdBtn = makeNavButton(title: "→", action: #selector(goFwdTapped))
        let reloadBtn = makeNavButton(title: "↻", action: #selector(reloadTapped))

        let closeBtn = UIButton(type: .system)
        closeBtn.setTitle("✕", for: .normal)
        closeBtn.setTitleColor(.white, for: .normal)
        closeBtn.titleLabel?.font = .boldSystemFont(ofSize: 15)
        closeBtn.backgroundColor = UIColor(red: 0.91, green: 0.33, blue: 0.13, alpha: 1.0)
        closeBtn.layer.cornerRadius = 14
        closeBtn.translatesAutoresizingMaskIntoConstraints = false
        closeBtn.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)

        urlField.translatesAutoresizingMaskIntoConstraints = false
        urlField.backgroundColor = UIColor(red: 0.07, green: 0.08, blue: 0.11, alpha: 1.0)
        urlField.textColor = .white
        urlField.font = .systemFont(ofSize: 14)
        urlField.layer.cornerRadius = 8
        urlField.layer.borderWidth = 1
        urlField.layer.borderColor = UIColor(white: 1.0, alpha: 0.15).cgColor
        urlField.autocapitalizationType = .none
        urlField.autocorrectionType = .no
        urlField.keyboardType = .URL
        urlField.returnKeyType = .go
        urlField.leftView = UIView(frame: CGRect(x: 0, y: 0, width: 8, height: 1))
        urlField.leftViewMode = .always
        urlField.text = initialURL.absoluteString
        urlField.delegate = self

        let navStack = UIStackView(arrangedSubviews: [backBtn, fwdBtn, urlField, reloadBtn, closeBtn])
        navStack.translatesAutoresizingMaskIntoConstraints = false
        navStack.axis = .horizontal
        navStack.spacing = 6
        navStack.alignment = .center
        topBar.addSubview(navStack)

        // Barra de abas multi-aba
        tabScroll.translatesAutoresizingMaskIntoConstraints = false
        tabScroll.backgroundColor = UIColor(red: 0.10, green: 0.10, blue: 0.14, alpha: 1.0)
        tabScroll.showsHorizontalScrollIndicator = false
        view.addSubview(tabScroll)

        tabStack.translatesAutoresizingMaskIntoConstraints = false
        tabStack.axis = .horizontal
        tabStack.spacing = 6
        tabStack.alignment = .center
        tabScroll.addSubview(tabStack)

        // Barra de ferramentas Pro
        toolsBar.translatesAutoresizingMaskIntoConstraints = false
        toolsBar.backgroundColor = UIColor(red: 0.11, green: 0.11, blue: 0.15, alpha: 1.0)
        toolsBar.showsHorizontalScrollIndicator = false
        view.addSubview(toolsBar)

        toolsStack.translatesAutoresizingMaskIntoConstraints = false
        toolsStack.axis = .horizontal
        toolsStack.spacing = 6
        toolsStack.alignment = .center
        toolsBar.addSubview(toolsStack)

        pcButton = makeToolButton(title: "🖥 PC", action: #selector(toggleDesktopTapped))
        adButton = makeToolButton(title: "🛡 AdBlock", action: #selector(toggleAdBlockTapped))
        darkButton = makeToolButton(title: "🌙 Dark", action: #selector(toggleDarkTapped))
        readerButton = makeToolButton(title: "📖 Ler", action: #selector(toggleReaderTapped))
        let favButton = makeToolButton(title: "★ Fav", action: #selector(bookmarkTapped))
        let zoomOutButton = makeToolButton(title: "A-", action: #selector(zoomOutTapped))
        let zoomInButton = makeToolButton(title: "A+", action: #selector(zoomInTapped))
        let findButton = makeToolButton(title: "🔍 Buscar", action: #selector(findInPageTapped))
        let installButton = makeToolButton(title: "⬇ App", action: #selector(installAsAppTapped))
        let shareButton = makeToolButton(title: "⤴", action: #selector(shareTapped))

        [pcButton!, adButton!, darkButton!, readerButton!, favButton, zoomOutButton, zoomInButton, findButton, installButton, shareButton].forEach {
            toolsStack.addArrangedSubview($0)
        }

        progressBar.translatesAutoresizingMaskIntoConstraints = false
        progressBar.tintColor = UIColor(red: 0.91, green: 0.33, blue: 0.13, alpha: 1.0)
        progressBar.trackTintColor = .clear
        view.addSubview(progressBar)

        webContainer.translatesAutoresizingMaskIntoConstraints = false
        webContainer.backgroundColor = .black
        view.addSubview(webContainer)

        NSLayoutConstraint.activate([
            headerBackdrop.topAnchor.constraint(equalTo: view.topAnchor),
            headerBackdrop.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            headerBackdrop.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            headerBackdrop.bottomAnchor.constraint(equalTo: toolsBar.bottomAnchor),

            topBar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            topBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            topBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            topBar.heightAnchor.constraint(equalToConstant: 44),

            navStack.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 8),
            navStack.trailingAnchor.constraint(equalTo: topBar.trailingAnchor, constant: -8),
            navStack.centerYAnchor.constraint(equalTo: topBar.centerYAnchor),

            backBtn.widthAnchor.constraint(equalToConstant: 26),
            fwdBtn.widthAnchor.constraint(equalToConstant: 26),
            reloadBtn.widthAnchor.constraint(equalToConstant: 26),
            closeBtn.widthAnchor.constraint(equalToConstant: 28),
            closeBtn.heightAnchor.constraint(equalToConstant: 28),
            urlField.heightAnchor.constraint(equalToConstant: 32),

            tabScroll.topAnchor.constraint(equalTo: topBar.bottomAnchor),
            tabScroll.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            tabScroll.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            tabScroll.heightAnchor.constraint(equalToConstant: 32),

            tabStack.topAnchor.constraint(equalTo: tabScroll.contentLayoutGuide.topAnchor, constant: 3),
            tabStack.bottomAnchor.constraint(equalTo: tabScroll.contentLayoutGuide.bottomAnchor, constant: -3),
            tabStack.leadingAnchor.constraint(equalTo: tabScroll.contentLayoutGuide.leadingAnchor, constant: 8),
            tabStack.trailingAnchor.constraint(equalTo: tabScroll.contentLayoutGuide.trailingAnchor, constant: -8),
            tabStack.heightAnchor.constraint(equalToConstant: 26),

            toolsBar.topAnchor.constraint(equalTo: tabScroll.bottomAnchor),
            toolsBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            toolsBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            toolsBar.heightAnchor.constraint(equalToConstant: 32),

            toolsStack.leadingAnchor.constraint(equalTo: toolsBar.contentLayoutGuide.leadingAnchor, constant: 8),
            toolsStack.trailingAnchor.constraint(equalTo: toolsBar.contentLayoutGuide.trailingAnchor, constant: -8),
            toolsStack.topAnchor.constraint(equalTo: toolsBar.contentLayoutGuide.topAnchor, constant: 3),
            toolsStack.bottomAnchor.constraint(equalTo: toolsBar.contentLayoutGuide.bottomAnchor, constant: -3),
            toolsStack.heightAnchor.constraint(equalToConstant: 26),

            progressBar.topAnchor.constraint(equalTo: toolsBar.bottomAnchor),
            progressBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progressBar.heightAnchor.constraint(equalToConstant: 2),

            webContainer.topAnchor.constraint(equalTo: progressBar.bottomAnchor),
            webContainer.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webContainer.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webContainer.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        compileAdBlockRules { [weak self] in
            guard let self = self else { return }
            let saved = UserDefaults.standard.stringArray(forKey: self.savedTabsKey) ?? []
            for rawUrl in saved.prefix(3) {
                if rawUrl != self.initialURL.absoluteString, let restoredUrl = URL(string: rawUrl) {
                    self.openNewTab(url: restoredUrl, isPrivate: false)
                }
            }
            self.openNewTab(url: self.initialURL, isPrivate: false)
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        persistOpenTabs()
    }

    private func persistOpenTabs() {
        let urls = tabs
            .filter { !$0.isPrivate }
            .compactMap { $0.webView.url?.absoluteString ?? $0.urlString }
            .filter { $0.hasPrefix("http") }
        UserDefaults.standard.set(Array(urls.prefix(4)), forKey: savedTabsKey)
    }

    private func compileAdBlockRules(completion: @escaping () -> Void) {
        let domains = [
            "doubleclick.net",
            "googlesyndication.com",
            "googleadservices.com",
            "adservice.google.com",
            "taboola.com",
            "outbrain.com",
            "criteo.com",
            "analytics.google.com",
            "connect.facebook.net",
        ]
        let rules: [[String: Any]] = domains.map { domain in
            [
                "trigger": ["url-filter": domain],
                "action": ["type": "block"],
            ]
        }
        guard
            let data = try? JSONSerialization.data(withJSONObject: rules, options: []),
            let json = String(data: data, encoding: .utf8)
        else {
            completion()
            return
        }
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "UbuntuAdBlockRulesV1",
            encodedContentRuleList: json
        ) { [weak self] list, _ in
            DispatchQueue.main.async {
                self?.adBlockRuleList = list
                completion()
            }
        }
    }

    private var activeTab: BrowserTab? {
        guard tabs.indices.contains(activeTabIndex) else { return nil }
        return tabs[activeTabIndex]
    }

    private func openNewTab(url: URL, isPrivate: Bool) {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.websiteDataStore = isPrivate ? .nonPersistent() : .default()
        if adBlockEnabled, let list = adBlockRuleList {
            config.userContentController.add(list)
        }

        let wv = WKWebView(frame: .zero, configuration: config)
        wv.translatesAutoresizingMaskIntoConstraints = false
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.allowsBackForwardNavigationGestures = true
        wv.isHidden = true
        webContainer.addSubview(wv)
        NSLayoutConstraint.activate([
            wv.topAnchor.constraint(equalTo: webContainer.topAnchor),
            wv.leadingAnchor.constraint(equalTo: webContainer.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: webContainer.trailingAnchor),
            wv.bottomAnchor.constraint(equalTo: webContainer.bottomAnchor),
        ])

        let tab = BrowserTab(webView: wv, isPrivate: isPrivate, initialURL: url)
        tabs.append(tab)
        switchToTab(index: tabs.count - 1)
        wv.load(URLRequest(url: url))
    }

    private func switchToTab(index: Int) {
        guard tabs.indices.contains(index) else { return }
        detachProgressObserver()
        for (idx, t) in tabs.enumerated() {
            t.webView.isHidden = (idx != index)
        }
        activeTabIndex = index
        let tab = tabs[index]
        attachProgressObserver(to: tab.webView)
        urlField.text = tab.webView.url?.absoluteString ?? tab.urlString
        refreshTabBar()
        refreshToolStates()
    }

    private func closeTab(index: Int) {
        guard tabs.indices.contains(index) else { return }
        if tabs.count == 1 {
            dismiss(animated: true)
            return
        }
        let removed = tabs.remove(at: index)
        if observedWebView === removed.webView {
            detachProgressObserver()
        }
        removed.webView.stopLoading()
        removed.webView.removeFromSuperview()

        let nextIdx = min(activeTabIndex, tabs.count - 1)
        switchToTab(index: max(0, nextIdx))
    }

    private func detachProgressObserver() {
        if let wv = observedWebView {
            wv.removeObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress))
            observedWebView = nil
        }
    }

    private func attachProgressObserver(to wv: WKWebView) {
        detachProgressObserver()
        wv.addObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress), options: .new, context: nil)
        observedWebView = wv
        let p = Float(wv.estimatedProgress)
        progressBar.progress = p
        progressBar.isHidden = (p >= 1.0 || p <= 0.0)
    }

    private func refreshTabBar() {
        tabStack.arrangedSubviews.forEach {
            tabStack.removeArrangedSubview($0)
            $0.removeFromSuperview()
        }

        for (idx, tab) in tabs.enumerated() {
            let pill = UIView()
            pill.layer.cornerRadius = 8
            pill.layer.borderWidth = 1
            let isActive = idx == activeTabIndex
            if tab.isPrivate {
                pill.backgroundColor = isActive
                    ? UIColor(red: 0.47, green: 0.13, blue: 0.44, alpha: 0.85)
                    : UIColor(red: 0.30, green: 0.10, blue: 0.28, alpha: 0.55)
            } else {
                pill.backgroundColor = isActive
                    ? UIColor(red: 0.20, green: 0.21, blue: 0.27, alpha: 1.0)
                    : UIColor(white: 1.0, alpha: 0.06)
            }
            pill.layer.borderColor = isActive
                ? UIColor(red: 0.91, green: 0.33, blue: 0.13, alpha: 1.0).cgColor
                : UIColor(white: 1.0, alpha: 0.14).cgColor

            let selectBtn = UIButton(type: .system)
            let prefix = tab.isPrivate ? "🕵 " : ""
            let label = String(tab.title.prefix(16))
            selectBtn.setTitle("\(prefix)\(label)", for: .normal)
            selectBtn.setTitleColor(.white, for: .normal)
            selectBtn.titleLabel?.font = .systemFont(ofSize: 11.5, weight: isActive ? .semibold : .regular)
            selectBtn.tag = idx
            selectBtn.addTarget(self, action: #selector(tabTapped(_:)), for: .touchUpInside)

            let closeTabBtn = UIButton(type: .system)
            closeTabBtn.setTitle("×", for: .normal)
            closeTabBtn.setTitleColor(UIColor(white: 1.0, alpha: 0.75), for: .normal)
            closeTabBtn.titleLabel?.font = .boldSystemFont(ofSize: 13)
            closeTabBtn.tag = idx
            closeTabBtn.addTarget(self, action: #selector(closeTabTapped(_:)), for: .touchUpInside)

            let inner = UIStackView(arrangedSubviews: [selectBtn, closeTabBtn])
            inner.translatesAutoresizingMaskIntoConstraints = false
            inner.axis = .horizontal
            inner.spacing = 4
            pill.addSubview(inner)
            NSLayoutConstraint.activate([
                inner.topAnchor.constraint(equalTo: pill.topAnchor, constant: 2),
                inner.bottomAnchor.constraint(equalTo: pill.bottomAnchor, constant: -2),
                inner.leadingAnchor.constraint(equalTo: pill.leadingAnchor, constant: 8),
                inner.trailingAnchor.constraint(equalTo: pill.trailingAnchor, constant: -6),
                closeTabBtn.widthAnchor.constraint(equalToConstant: 16),
            ])
            tabStack.addArrangedSubview(pill)
        }

        let newTabBtn = makeActionChip(title: "+ Aba", bg: UIColor(white: 1.0, alpha: 0.12), action: #selector(newNormalTabTapped))
        let privTabBtn = makeActionChip(title: "+ 🕵", bg: UIColor(red: 0.47, green: 0.13, blue: 0.44, alpha: 0.75), action: #selector(newPrivateTabTapped))
        tabStack.addArrangedSubview(newTabBtn)
        tabStack.addArrangedSubview(privTabBtn)
    }

    private func refreshToolStates() {
        let activeColor = UIColor(red: 0.91, green: 0.33, blue: 0.13, alpha: 0.9)
        let normalColor = UIColor(white: 1.0, alpha: 0.10)
        pcButton.backgroundColor = (activeTab?.desktopMode == true) ? activeColor : normalColor
        adButton.backgroundColor = adBlockEnabled ? activeColor : normalColor
        darkButton.backgroundColor = (activeTab?.darkMode == true) ? activeColor : normalColor
        readerButton.backgroundColor = (activeTab?.readerMode == true) ? activeColor : normalColor
    }

    private func makeActionChip(title: String, bg: UIColor, action: Selector) -> UIButton {
        let b = UIButton(type: .system)
        b.setTitle(title, for: .normal)
        b.setTitleColor(.white, for: .normal)
        b.titleLabel?.font = .boldSystemFont(ofSize: 11.5)
        b.backgroundColor = bg
        b.layer.cornerRadius = 8
        b.contentEdgeInsets = UIEdgeInsets(top: 3, left: 8, bottom: 3, right: 8)
        b.addTarget(self, action: action, for: .touchUpInside)
        return b
    }

    private func makeNavButton(title: String, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.setTitleColor(.white, for: .normal)
        btn.titleLabel?.font = .boldSystemFont(ofSize: 16)
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    private func makeToolButton(title: String, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.setTitleColor(.white, for: .normal)
        btn.titleLabel?.font = .systemFont(ofSize: 11, weight: .semibold)
        btn.backgroundColor = UIColor(white: 1.0, alpha: 0.10)
        btn.layer.cornerRadius = 7
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    @objc private func tabTapped(_ sender: UIButton) {
        switchToTab(index: sender.tag)
    }

    @objc private func closeTabTapped(_ sender: UIButton) {
        closeTab(index: sender.tag)
    }

    @objc private func newNormalTabTapped() {
        openNewTab(url: URL(string: "https://www.google.com")!, isPrivate: false)
    }

    @objc private func newPrivateTabTapped() {
        openNewTab(url: URL(string: "https://duckduckgo.com")!, isPrivate: true)
    }

    @objc private func goBackTapped() {
        if activeTab?.webView.canGoBack == true { activeTab?.webView.goBack() }
    }

    @objc private func goFwdTapped() {
        if activeTab?.webView.canGoForward == true { activeTab?.webView.goForward() }
    }

    @objc private func reloadTapped() {
        activeTab?.webView.reload()
    }

    @objc private func closeTapped() {
        persistOpenTabs()
        dismiss(animated: true)
    }

    @objc private func toggleReaderTapped() {
        guard let tab = activeTab else { return }
        tab.readerMode.toggle()
        refreshToolStates()
        tab.webView.evaluateJavaScript(readerModeScript)
    }

    @objc private func bookmarkTapped() {
        guard let tab = activeTab else { return }
        let urlStr = tab.webView.url?.absoluteString ?? tab.urlString
        let pageTitle = (tab.webView.title?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
            $0.isEmpty ? nil : $0
        } ?? tab.title
        onBookmarkPage?(pageTitle, urlStr)
        let alert = UIAlertController(
            title: "Salvo nos Favoritos",
            message: "\(pageTitle) foi salvo nos favoritos do Chromium Ubuntu.",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }

    @objc private func zoomOutTapped() {
        guard let tab = activeTab else { return }
        tab.zoomScale = max(0.75, tab.zoomScale - 0.15)
        tab.webView.evaluateJavaScript("document.documentElement.style.zoom='\(tab.zoomScale)';")
    }

    @objc private func zoomInTapped() {
        guard let tab = activeTab else { return }
        tab.zoomScale = min(1.6, tab.zoomScale + 0.15)
        tab.webView.evaluateJavaScript("document.documentElement.style.zoom='\(tab.zoomScale)';")
    }

    @objc private func shareTapped() {
        guard let tab = activeTab else { return }
        let urlStr = tab.webView.url?.absoluteString ?? tab.urlString
        guard let url = URL(string: urlStr) else { return }
        let activityVC = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        activityVC.popoverPresentationController?.sourceView = self.view
        activityVC.popoverPresentationController?.sourceRect = CGRect(x: self.view.bounds.midX, y: 120, width: 1, height: 1)
        present(activityVC, animated: true)
    }

    @objc private func toggleDesktopTapped() {
        guard let tab = activeTab else { return }
        tab.desktopMode.toggle()
        tab.webView.customUserAgent = tab.desktopMode ? desktopUserAgent : nil
        refreshToolStates()
        tab.webView.reload()
    }

    @objc private func toggleAdBlockTapped() {
        adBlockEnabled.toggle()
        for t in tabs {
            let ucc = t.webView.configuration.userContentController
            ucc.removeAllContentRuleLists()
            if adBlockEnabled, let list = adBlockRuleList {
                ucc.add(list)
            }
        }
        refreshToolStates()
        activeTab?.webView.reload()
    }

    @objc private func toggleDarkTapped() {
        guard let tab = activeTab else { return }
        tab.darkMode.toggle()
        refreshToolStates()
        tab.webView.evaluateJavaScript(tab.darkMode ? darkCssScript : removeDarkCssScript)
    }

    @objc private func findInPageTapped() {
        let alert = UIAlertController(title: "Buscar na Página", message: nil, preferredStyle: .alert)
        alert.addTextField { tf in
            tf.placeholder = "Digite o termo..."
        }
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel))
        alert.addAction(UIAlertAction(title: "Buscar", style: .default) { [weak self] _ in
            guard let query = alert.textFields?.first?.text, !query.isEmpty else { return }
            let escaped = query
                .replacingOccurrences(of: "\\", with: "\\\\")
                .replacingOccurrences(of: "'", with: "\\'")
            self?.activeTab?.webView.evaluateJavaScript("window.find('\(escaped)', false, false, true);")
        })
        present(alert, animated: true)
    }

    @objc private func installAsAppTapped() {
        guard let tab = activeTab else { return }
        let urlStr = tab.webView.url?.absoluteString ?? tab.urlString
        let appTitle = (tab.webView.title?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap {
            $0.isEmpty ? nil : $0
        } ?? tab.title
        onInstallWebApp?(appTitle, urlStr)
        let okAlert = UIAlertController(
            title: "App instalado no Ubuntu",
            message: "\(appTitle) foi adicionado à Central / Launcher do Ubuntu 26.04.",
            preferredStyle: .alert
        )
        okAlert.addAction(UIAlertAction(title: "OK", style: .default))
        present(okAlert, animated: true)
    }

    override func observeValue(
        forKeyPath keyPath: String?,
        of object: Any?,
        change: [NSKeyValueChangeKey: Any]?,
        context: UnsafeMutableRawPointer?
    ) {
        if keyPath == "estimatedProgress", let wv = object as? WKWebView, wv === observedWebView {
            let progress = Float(wv.estimatedProgress)
            progressBar.progress = progress
            progressBar.isHidden = progress >= 1.0
        }
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        textField.resignFirstResponder()
        let raw = (textField.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return true }
        let targetStr: String
        if raw.hasPrefix("http://") || raw.hasPrefix("https://") {
            targetStr = raw
        } else if !raw.contains(" ") && raw.contains(".") {
            targetStr = "https://\(raw)"
        } else {
            let encoded = raw.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? raw
            targetStr = "https://www.google.com/search?q=\(encoded)"
        }
        if let url = URL(string: targetStr) {
            activeTab?.webView.load(URLRequest(url: url))
        }
        return true
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard let tab = tabs.first(where: { $0.webView === webView }) else { return }
        if let u = webView.url?.absoluteString {
            tab.urlString = u
            if activeTab?.webView === webView { urlField.text = u }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let tab = tabs.first(where: { $0.webView === webView }) else { return }
        if let u = webView.url?.absoluteString {
            tab.urlString = u
            if activeTab?.webView === webView { urlField.text = u }
        }
        if let pageTitle = webView.title, !pageTitle.isEmpty {
            tab.title = pageTitle
        } else if let host = webView.url?.host {
            tab.title = host
        }
        if tab.darkMode {
            webView.evaluateJavaScript(darkCssScript)
        }
        if abs(tab.zoomScale - 1.0) > 0.01 {
            webView.evaluateJavaScript("document.documentElement.style.zoom='\(tab.zoomScale)';")
        }
        refreshTabBar()
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if navigationAction.targetFrame == nil {
            webView.load(navigationAction.request)
        }
        return nil
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationResponse: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let safeName = suggestedFilename.isEmpty ? "download.bin" : suggestedFilename
        let dest = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString)_\(safeName)")
        let mime = response.mimeType ?? "application/octet-stream"
        downloadsMeta[ObjectIdentifier(download)] = (dest, safeName, mime)
        completionHandler(dest)
    }

    func downloadDidFinish(_ download: WKDownload) {
        let key = ObjectIdentifier(download)
        guard let meta = downloadsMeta.removeValue(forKey: key) else { return }
        defer { try? FileManager.default.removeItem(at: meta.destUrl) }

        guard let data = try? Data(contentsOf: meta.destUrl) else { return }
        if data.count > 8 * 1024 * 1024 {
            let alert = UIAlertController(
                title: "Download muito grande",
                message: "\(meta.fileName) excede o limite de 8 MB para gravação no VFS local.",
                preferredStyle: .alert
            )
            alert.addAction(UIAlertAction(title: "OK", style: .default))
            present(alert, animated: true)
            return
        }

        let b64 = data.base64EncodedString()
        onFileDownloaded?(meta.fileName, meta.mimeType, b64, data.count)

        let alert = UIAlertController(
            title: "Download Concluído",
            message: "\(meta.fileName) foi salvo em /home/ubuntu/Downloads.",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let key = ObjectIdentifier(download)
        if let meta = downloadsMeta.removeValue(forKey: key) {
            try? FileManager.default.removeItem(at: meta.destUrl)
        }
    }

    // MARK: - JS Dialogs (WKUIDelegate)
    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: webView.url?.host ?? "Aviso", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: webView.url?.host ?? "Confirmar", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = UIAlertController(title: webView.url?.host ?? "Entrada", message: prompt, preferredStyle: .alert)
        alert.addTextField { tf in tf.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            completionHandler(alert.textFields?.first?.text)
        })
        present(alert, animated: true)
    }
}

@objc(UbuntuWebViewPlugin)
public class UbuntuWebViewPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "UbuntuWebViewPlugin"
    public let jsName = "UbuntuWebView"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    @objc func open(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"), let parsedUrl = URL(string: urlString) else {
            call.reject("URL inválida")
            return
        }
        DispatchQueue.main.async {
            let vc = UbuntuWebBrowserViewController(url: parsedUrl)
            vc.onFileDownloaded = { [weak self] name, mimeType, base64, size in
                self?.notifyListeners("fileDownloaded", data: [
                    "name": name,
                    "mimeType": mimeType,
                    "base64": base64,
                    "size": size,
                ])
            }
            vc.onInstallWebApp = { [weak self] title, url in
                self?.notifyListeners("installWebApp", data: [
                    "title": title,
                    "url": url,
                ])
            }
            vc.onBookmarkPage = { [weak self] title, url in
                self?.notifyListeners("bookmarkPage", data: [
                    "title": title,
                    "url": url,
                ])
            }
            self.bridge?.viewController?.present(vc, animated: true) {
                call.resolve()
            }
        }
    }
}

@objc(UbuntuSystemPlugin)
public class UbuntuSystemPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "UbuntuSystemPlugin"
    public let jsName = "UbuntuSystem"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getDeviceStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBrightness", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTorch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticateBiometric", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getHardwareTelemetry", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureScreenshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speakText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopSpeaking", returnType: CAPPluginReturnPromise),
    ]

    private let speechSynth = AVSpeechSynthesizer()

    @objc func getDeviceStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            UIDevice.current.isBatteryMonitoringEnabled = true
            let rawLevel = UIDevice.current.batteryLevel
            let level = rawLevel < 0 ? -1 : Int(round(rawLevel * 100))
            let state = UIDevice.current.batteryState
            let charging = (state == .charging || state == .full)
            let stateStr: String
            switch state {
            case .charging: stateStr = "charging"
            case .full: stateStr = "full"
            case .unplugged: stateStr = "unplugged"
            default: stateStr = "unknown"
            }

            let screen = self.bridge?.viewController?.view.window?.windowScene?.screen ?? UIScreen.main
            let brightnessPct = Int(round(screen.brightness * 100))
            let torchOn = AVCaptureDevice.default(for: .video)?.torchMode == .on

            call.resolve([
                "batteryLevel": level,
                "isCharging": charging,
                "batteryState": stateStr,
                "brightness": brightnessPct,
                "torchOn": torchOn,
            ])
        }
    }

    @objc func setBrightness(_ call: CAPPluginCall) {
        let level = call.getDouble("level") ?? 100.0
        let clamped = max(0.05, min(1.0, level / 100.0))
        DispatchQueue.main.async {
            let screen = self.bridge?.viewController?.view.window?.windowScene?.screen ?? UIScreen.main
            screen.brightness = CGFloat(clamped)
            call.resolve(["brightness": Int(round(clamped * 100))])
        }
    }

    @objc func setTorch(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else {
            call.resolve(["enabled": false, "available": false])
            return
        }
        do {
            try device.lockForConfiguration()
            if enabled {
                try device.setTorchModeOn(level: 1.0)
            } else {
                device.torchMode = .off
            }
            device.unlockForConfiguration()
            call.resolve(["enabled": device.torchMode == .on, "available": true])
        } catch {
            call.resolve(["enabled": false, "available": true])
        }
    }

    @objc func haptic(_ call: CAPPluginCall) {
        let style = call.getString("style") ?? "light"
        DispatchQueue.main.async {
            switch style {
            case "success":
                let g = UINotificationFeedbackGenerator()
                g.notificationOccurred(.success)
            case "warning":
                let g = UINotificationFeedbackGenerator()
                g.notificationOccurred(.warning)
            case "error":
                let g = UINotificationFeedbackGenerator()
                g.notificationOccurred(.error)
            case "heavy":
                let g = UIImpactFeedbackGenerator(style: .heavy)
                g.impactOccurred()
            case "medium":
                let g = UIImpactFeedbackGenerator(style: .medium)
                g.impactOccurred()
            default:
                let g = UIImpactFeedbackGenerator(style: .light)
                g.impactOccurred()
            }
            call.resolve()
        }
    }

    @objc func authenticateBiometric(_ call: CAPPluginCall) {
        let context = LAContext()
        var authError: NSError?
        let reason = "Desbloquear Ubuntu 26.04 Mobile"

        let policy: LAPolicy
        if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &authError) {
            policy = .deviceOwnerAuthenticationWithBiometrics
        } else if context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &authError) {
            policy = .deviceOwnerAuthentication
        } else {
            call.resolve([
                "success": false,
                "biometryType": "none",
                "error": authError?.localizedDescription ?? "Biometria indisponível neste dispositivo",
            ])
            return
        }

        let bioType: String
        switch context.biometryType {
        case .faceID: bioType = "faceID"
        case .touchID: bioType = "touchID"
        default: bioType = "passcode"
        }

        context.evaluatePolicy(policy, localizedReason: reason) { ok, err in
            DispatchQueue.main.async {
                call.resolve([
                    "success": ok,
                    "biometryType": bioType,
                    "error": err?.localizedDescription ?? "",
                ])
            }
        }
    }

    @objc func scheduleNotification(_ call: CAPPluginCall) {
        guard
            let id = call.getString("id"),
            let title = call.getString("title"),
            let body = call.getString("body")
        else {
            call.reject("Parâmetros de notificação inválidos")
            return
        }

        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            if !granted {
                call.resolve(["scheduled": false])
                return
            }

            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default

            let trigger: UNNotificationTrigger
            if let hour = call.getInt("hour"), let minute = call.getInt("minute") {
                var comps = DateComponents()
                comps.hour = hour
                comps.minute = minute
                let repeats = call.getBool("repeats") ?? false
                trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: repeats)
            } else {
                let delay = max(1.0, call.getDouble("delaySeconds") ?? 5.0)
                trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
            }

            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
            center.add(request) { err in
                call.resolve(["scheduled": err == nil])
            }
        }
    }

    @objc func cancelNotification(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else {
            call.resolve()
            return
        }
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
        call.resolve()
    }

    @objc func getHardwareTelemetry(_ call: CAPPluginCall) {
        let info = ProcessInfo.processInfo
        let ramGB = Double(info.physicalMemory) / 1_073_741_824.0
        let cores = info.processorCount
        let uptimeSec = Int(info.systemUptime)
        let lowPower = info.isLowPowerModeEnabled
        let thermalStr: String
        switch info.thermalState {
        case .nominal: thermalStr = "normal"
        case .fair: thermalStr = "morno"
        case .serious: thermalStr = "quente"
        case .critical: thermalStr = "critico"
        @unknown default: thermalStr = "normal"
        }

        var freeGB = 0.0
        var totalGB = 0.0
        let homeURL = URL(fileURLWithPath: NSHomeDirectory())
        if let vals = try? homeURL.resourceValues(forKeys: [
            .volumeAvailableCapacityForImportantUsageKey,
            .volumeTotalCapacityKey,
        ]) {
            if let free = vals.volumeAvailableCapacityForImportantUsage {
                freeGB = Double(free) / 1_073_741_824.0
            }
            if let total = vals.volumeTotalCapacity {
                totalGB = Double(total) / 1_073_741_824.0
            }
        }

        call.resolve([
            "ramTotalGB": (ramGB * 10).rounded() / 10,
            "processorCount": cores,
            "thermalState": thermalStr,
            "lowPowerMode": lowPower,
            "systemUptimeSec": uptimeSec,
            "freeStorageGB": (freeGB * 10).rounded() / 10,
            "totalStorageGB": (totalGB * 10).rounded() / 10,
        ])
    }

    @objc func captureScreenshot(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let win = self.bridge?.viewController?.view.window else {
                call.reject("Janela indisponível")
                return
            }
            let renderer = UIGraphicsImageRenderer(bounds: win.bounds)
            let image = renderer.image { _ in
                win.drawHierarchy(in: win.bounds, afterScreenUpdates: false)
            }
            guard let data = image.jpegData(compressionQuality: 0.85) else {
                call.reject("Falha ao codificar captura")
                return
            }
            call.resolve([
                "base64": data.base64EncodedString(),
                "width": Int(win.bounds.width),
                "height": Int(win.bounds.height),
            ])
        }
    }

    @objc func speakText(_ call: CAPPluginCall) {
        let text = (call.getString("text") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else {
            call.resolve()
            return
        }
        let rate = Float(call.getDouble("rate") ?? 0.5)
        DispatchQueue.main.async {
            if self.speechSynth.isSpeaking {
                self.speechSynth.stopSpeaking(at: .immediate)
            }
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = AVSpeechSynthesisVoice(language: "pt-BR")
            utterance.rate = max(0.3, min(0.65, rate))
            self.speechSynth.speak(utterance)
            call.resolve()
        }
    }

    @objc func stopSpeaking(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.speechSynth.isSpeaking {
                self.speechSynth.stopSpeaking(at: .immediate)
            }
            call.resolve()
        }
    }
}

class UbuntuBridgeViewController: CAPBridgeViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        webView?.scrollView.contentInsetAdjustmentBehavior = .never
    }

    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(UbuntuWebViewPlugin())
        bridge?.registerPluginInstance(UbuntuSystemPlugin())
    }
}

final class FullscreenContainerViewController: UIViewController {
    private let bridgeVC = UbuntuBridgeViewController()

    override var prefersStatusBarHidden: Bool {
        true
    }

    override var prefersHomeIndicatorAutoHidden: Bool {
        true
    }

    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge {
        [.top, .bottom]
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        .lightContent
    }

    override var childForStatusBarHidden: UIViewController? {
        nil
    }

    override var childForHomeIndicatorAutoHidden: UIViewController? {
        nil
    }

    override var childForScreenEdgesDeferringSystemGestures: UIViewController? {
        nil
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        addChild(bridgeVC)
        bridgeVC.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bridgeVC.view)
        NSLayoutConstraint.activate([
            bridgeVC.view.topAnchor.constraint(equalTo: view.topAnchor),
            bridgeVC.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bridgeVC.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bridgeVC.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        bridgeVC.didMove(toParent: self)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = FullscreenContainerViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
