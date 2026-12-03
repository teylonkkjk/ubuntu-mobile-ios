import UIKit
import WebKit
import Capacitor

final class UbuntuWebBrowserViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, UITextFieldDelegate {
    private let initialURL: URL
    private var webView: WKWebView!
    private let urlField = UITextField()
    private let progressBar = UIProgressView(progressViewStyle: .bar)
    private var isObservingProgress = false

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
        if isObservingProgress {
            webView?.removeObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress))
            isObservingProgress = false
        }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        .lightContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.09, green: 0.09, blue: 0.12, alpha: 1.0)

        let topBar = UIView()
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
        urlField.font = .systemFont(ofSize: 15)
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

        let stack = UIStackView(arrangedSubviews: [backBtn, fwdBtn, urlField, reloadBtn, closeBtn])
        stack.translatesAutoresizingMaskIntoConstraints = false
        stack.axis = .horizontal
        stack.spacing = 6
        stack.alignment = .center
        topBar.addSubview(stack)

        progressBar.translatesAutoresizingMaskIntoConstraints = false
        progressBar.tintColor = UIColor(red: 0.91, green: 0.33, blue: 0.13, alpha: 1.0)
        progressBar.trackTintColor = .clear
        view.addSubview(progressBar)

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.websiteDataStore = .default()
        webView = WKWebView(frame: .zero, configuration: config)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        view.addSubview(webView)

        NSLayoutConstraint.activate([
            topBar.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            topBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            topBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            topBar.heightAnchor.constraint(equalToConstant: 46),

            stack.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 8),
            stack.trailingAnchor.constraint(equalTo: topBar.trailingAnchor, constant: -8),
            stack.centerYAnchor.constraint(equalTo: topBar.centerYAnchor),

            backBtn.widthAnchor.constraint(equalToConstant: 28),
            fwdBtn.widthAnchor.constraint(equalToConstant: 28),
            reloadBtn.widthAnchor.constraint(equalToConstant: 28),
            closeBtn.widthAnchor.constraint(equalToConstant: 28),
            closeBtn.heightAnchor.constraint(equalToConstant: 28),
            urlField.heightAnchor.constraint(equalToConstant: 32),

            progressBar.topAnchor.constraint(equalTo: topBar.bottomAnchor),
            progressBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            progressBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            progressBar.heightAnchor.constraint(equalToConstant: 2),

            webView.topAnchor.constraint(equalTo: progressBar.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        webView.addObserver(self, forKeyPath: #keyPath(WKWebView.estimatedProgress), options: .new, context: nil)
        isObservingProgress = true
        webView.load(URLRequest(url: initialURL))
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

    @objc private func goBackTapped() {
        if webView.canGoBack { webView.goBack() }
    }

    @objc private func goFwdTapped() {
        if webView.canGoForward { webView.goForward() }
    }

    @objc private func reloadTapped() {
        webView.reload()
    }

    @objc private func closeTapped() {
        dismiss(animated: true)
    }

    override func observeValue(
        forKeyPath keyPath: String?,
        of object: Any?,
        change: [NSKeyValueChangeKey: Any]?,
        context: UnsafeMutableRawPointer?
    ) {
        if keyPath == "estimatedProgress" {
            let progress = Float(webView.estimatedProgress)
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
            webView.load(URLRequest(url: url))
        }
        return true
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        urlField.text = webView.url?.absoluteString
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        urlField.text = webView.url?.absoluteString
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
            self.bridge?.viewController?.present(vc, animated: true) {
                call.resolve()
            }
        }
    }
}

class UbuntuBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(UbuntuWebViewPlugin())
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = UbuntuBridgeViewController()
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
