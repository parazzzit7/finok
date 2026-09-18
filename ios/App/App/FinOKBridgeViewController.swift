import Capacitor
import UIKit

/// Lets UIKit/Capacitor own WKWebView geometry, then informs the web viewport
/// once the native transition has completed.
final class FinOKBridgeViewController: CAPBridgeViewController {
    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)

        coordinator.animate(alongsideTransition: nil, completion: { [weak self] _ in
            self?.webView?.evaluateJavaScript("window.dispatchEvent(new Event('orientationchange')); window.dispatchEvent(new Event('resize')); window.visualViewport?.dispatchEvent(new Event('resize'))")
        })
    }
}
