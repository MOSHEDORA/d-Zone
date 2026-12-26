# Keep WebView JS interfaces and AndroidX classes safe if minification is ever enabled
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
