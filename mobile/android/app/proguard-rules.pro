# Giữ nguyên các phương thức @JavascriptInterface cho AndroidHostBridge
-keepclassmembers class vn.khongdan.salesrepair.web.AndroidHostBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*
