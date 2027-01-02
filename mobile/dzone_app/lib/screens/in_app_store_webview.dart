import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import '../theme/dzone_theme.dart';

/// Opens a partner store URL (Amazon, Flipkart, Meesho, Myntra, etc.) right inside
/// D-Zone with persistent cookies/session so users sign in and check out inside
/// our app instead of getting bounced out to external apps or browsers.
Future<void> openInAppStoreWebView(
  BuildContext context, {
  required String url,
  String storeLabel = 'Partner Store',
}) async {
  final trimmed = url.trim();
  if (trimmed.isEmpty) return;
  await Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) => InAppStoreWebViewScreen(
        initialUrl: trimmed,
        storeLabel: storeLabel,
      ),
    ),
  );
}

class InAppStoreWebViewScreen extends StatefulWidget {
  final String initialUrl;
  final String storeLabel;

  const InAppStoreWebViewScreen({
    super.key,
    required this.initialUrl,
    required this.storeLabel,
  });

  @override
  State<InAppStoreWebViewScreen> createState() => _InAppStoreWebViewScreenState();
}

class _InAppStoreWebViewScreenState extends State<InAppStoreWebViewScreen> {
  late final WebViewController _controller;
  double _progress = 0;
  String _currentUrl = '';
  String _pageTitle = '';
  bool _canGoBack = false;
  bool _canGoForward = false;
  String _errorMessage = '';

  static const Set<String> _upiSchemes = {
    'upi',
    'tez',
    'phonepe',
    'paytmmp',
    'bhim',
    'gpay',
  };

  @override
  void initState() {
    super.initState();
    _currentUrl = widget.initialUrl;
    _pageTitle = widget.storeLabel;

    final controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      // Use a clean standard mobile Chrome UA so stores serve full login & checkout pages cleanly
      ..setNavigationDelegate(
        NavigationDelegate(
          onProgress: (p) {
            if (mounted) setState(() => _progress = p / 100.0);
          },
          onPageStarted: (url) {
            if (mounted) {
              setState(() {
                _currentUrl = url;
                _errorMessage = '';
              });
            }
          },
          onPageFinished: (url) async {
            final title = await _controller.getTitle() ?? '';
            final back = await _controller.canGoBack();
            final fwd = await _controller.canGoForward();
            if (mounted) {
              setState(() {
                _currentUrl = url;
                if (title.trim().isNotEmpty) _pageTitle = title.trim();
                _canGoBack = back;
                _canGoForward = fwd;
                _progress = 1.0;
              });
            }
          },
          onWebResourceError: (err) {
            if (err.isForMainFrame == true && mounted) {
              setState(() => _errorMessage = err.description);
            }
          },
          onNavigationRequest: (req) async {
            final raw = req.url.trim();
            final lower = raw.toLowerCase();

            // Always keep HTTP/HTTPS browsing & login inside our in-app WebView
            if (lower.startsWith('https://') || lower.startsWith('http://')) {
              return NavigationDecision.navigate;
            }

            // Convert Android intent:// links back to their HTTPS fallback URL inside our WebView
            if (lower.startsWith('intent://')) {
              final fallback = _extractIntentFallbackUrl(raw);
              if (fallback != null) {
                await _controller.loadRequest(Uri.parse(fallback));
              }
              return NavigationDecision.prevent;
            }

            // Allow UPI payment apps ONLY when the user taps a payment link at checkout
            final uri = Uri.tryParse(raw);
            final scheme = uri?.scheme.toLowerCase() ?? '';
            if (_upiSchemes.contains(scheme) && uri != null) {
              try {
                await launchUrl(uri, mode: LaunchMode.externalApplication);
              } catch (_) {}
              return NavigationDecision.prevent;
            }

            // Block partner-app deep links (amzn://, flipkart://, meesho://, myntra://, etc.)
            // so the user stays signed in and completes checkout right inside D-Zone.
            return NavigationDecision.prevent;
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.initialUrl));

    _controller = controller;
  }

  /// Extracts `S.browser_fallback_url=...` from an Android `intent://` link so we keep
  /// the user inside our in-app WebView instead of rerouting to an external store app.
  String? _extractIntentFallbackUrl(String intentUrl) {
    final match = RegExp(r'S\.browser_fallback_url=([^;]+)').firstMatch(intentUrl);
    if (match != null) {
      final decoded = Uri.decodeComponent(match.group(1) ?? '');
      if (decoded.startsWith('https://') || decoded.startsWith('http://')) {
        return decoded;
      }
    }
    return null;
  }

  String _displayHost(String url) {
    final uri = Uri.tryParse(url);
    if (uri == null || uri.host.isEmpty) return widget.storeLabel;
    return uri.host.replaceFirst(RegExp(r'^www\.'), '');
  }

  Future<void> _handleWillPop() async {
    if (await _controller.canGoBack()) {
      await _controller.goBack();
    } else if (mounted) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final host = _displayHost(_currentUrl);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _handleWillPop();
      },
      child: Scaffold(
        backgroundColor: Colors.white,
        appBar: AppBar(
          backgroundColor: DZoneTheme.ink,
          foregroundColor: DZoneTheme.paper,
          leading: IconButton(
            tooltip: 'Close store browser',
            icon: const Icon(Icons.close_rounded),
            onPressed: () => Navigator.of(context).pop(),
          ),
          titleSpacing: 0,
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.lock_rounded, size: 12, color: Color(0xFF34D399)),
                  const SizedBox(width: 4),
                  Flexible(
                    child: Text(
                      _pageTitle.isNotEmpty ? _pageTitle : widget.storeLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: DZoneTheme.paper),
                    ),
                  ),
                ],
              ),
              Text(
                '$host · Login stays inside D-Zone',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 10, color: DZoneTheme.gold),
              ),
            ],
          ),
          actions: [
            IconButton(
              tooltip: 'Reload',
              icon: const Icon(Icons.refresh_rounded, size: 20),
              onPressed: () => _controller.reload(),
            ),
            PopupMenuButton<String>(
              onSelected: (value) async {
                if (value == 'copy') {
                  await Clipboard.setData(ClipboardData(text: _currentUrl));
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Store link copied'), duration: Duration(seconds: 2)),
                    );
                  }
                } else if (value == 'external') {
                  final uri = Uri.tryParse(_currentUrl);
                  if (uri != null) {
                    await launchUrl(uri, mode: LaunchMode.externalApplication);
                  }
                }
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'copy', child: Text('Copy link')),
                PopupMenuItem(value: 'external', child: Text('Open in external browser')),
              ],
            ),
          ],
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(2.5),
            child: _progress < 1.0
                ? LinearProgressIndicator(
                    value: _progress > 0 ? _progress : null,
                    backgroundColor: DZoneTheme.ink,
                    valueColor: const AlwaysStoppedAnimation<Color>(DZoneTheme.gold),
                    minHeight: 2.5,
                  )
                : const SizedBox(height: 2.5),
          ),
        ),
        body: Stack(
          children: [
            WebViewWidget(controller: _controller),
            if (_errorMessage.isNotEmpty)
              Center(
                child: Container(
                  margin: const EdgeInsets.all(24),
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: DZoneTheme.border),
                    boxShadow: [
                      BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 16),
                    ],
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.wifi_off_rounded, size: 32, color: DZoneTheme.crimson),
                      const SizedBox(height: 8),
                      Text(
                        'Could not load $host',
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15, color: DZoneTheme.ink),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        _errorMessage,
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 12, color: DZoneTheme.muted),
                      ),
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        style: FilledButton.styleFrom(backgroundColor: DZoneTheme.ink),
                        onPressed: () {
                          setState(() => _errorMessage = '');
                          _controller.reload();
                        },
                        icon: const Icon(Icons.refresh_rounded, size: 16),
                        label: const Text('Retry Inside App'),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
        bottomNavigationBar: SafeArea(
          top: false,
          child: Container(
            height: 46,
            decoration: const BoxDecoration(
              color: DZoneTheme.paper,
              border: Border(top: BorderSide(color: DZoneTheme.border)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                IconButton(
                  tooltip: 'Back',
                  onPressed: _canGoBack ? () => _controller.goBack() : null,
                  icon: const Icon(Icons.arrow_back_ios_new_rounded, size: 18),
                ),
                IconButton(
                  tooltip: 'Forward',
                  onPressed: _canGoForward ? () => _controller.goForward() : null,
                  icon: const Icon(Icons.arrow_forward_ios_rounded, size: 18),
                ),
                TextButton.icon(
                  onPressed: () => _controller.loadRequest(Uri.parse(widget.initialUrl)),
                  icon: const Icon(Icons.storefront_rounded, size: 16, color: DZoneTheme.crimson),
                  label: const Text('Product Page', style: TextStyle(fontSize: 12, color: DZoneTheme.ink, fontWeight: FontWeight.w700)),
                ),
                IconButton(
                  tooltip: 'Refresh',
                  onPressed: () => _controller.reload(),
                  icon: const Icon(Icons.refresh_rounded, size: 19),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
