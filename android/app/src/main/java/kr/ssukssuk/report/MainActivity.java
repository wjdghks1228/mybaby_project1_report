package kr.ssukssuk.report;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.graphics.Color;
import android.view.WindowManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import org.json.JSONObject;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    public static final String EXTRA_QUICK_ACTION = "kr.ssukssuk.report.QUICK_ACTION";
    private String pendingQuickAction;
    private static boolean validQuickAction(String value) { return "sleep".equals(value) || "feeding".equals(value) || "temperature".equals(value) || "diaper".equals(value); }
    private static final String SITE_HOST = "baby-ssukssuk-report.wjdghks1228607146.chatgpt.site";
    private WebView web;
    private VoiceInput voice;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingBackup;
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        setContentView(web);
        web.setBackgroundColor(Color.TRANSPARENT);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        web.setPadding(0, 0, 0, 0);
        web.setFitsSystemWindows(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new BackupBridge(), "AndroidBackup");
        web.addJavascriptInterface(new WidgetBridge(), "AndroidWidget");
        voice = new VoiceInput(this, payload -> {
            if (web != null && !isFinishing()) web.evaluateJavascript("typeof window.ssukssukVoiceResult === 'function' && window.ssukssukVoiceResult(" + payload + ")", null);
        });
        web.addJavascriptInterface(voice, "AndroidVoice");
        web.addJavascriptInterface(new PublicLinkBridge(), "AndroidLinks");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) { deliverQuickAction(); }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                openPublicLink(request.getUrl());
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && SITE_HOST.equals(uri.getHost()) && uri.getPath() != null && uri.getPath().startsWith("/api/")) return null;
                if (!"https".equals(uri.getScheme()) || !"app.ssukssuk.local".equals(uri.getHost())) return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                String path = uri.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                if (path.contains("..")) return null;
                String mime = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : "text/html";
                try { return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1))); }
                catch (IOException e) { return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0])); }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE); intent.setType("application/json");
                startActivityForResult(intent, 101); return true;
            }
        });
        Uri incoming = getIntent().getData();
        String fragment = incoming != null && SITE_HOST.equals(incoming.getHost()) ? incoming.getFragment() : null;
        String localUrl = "https://app.ssukssuk.local/";
        String quickAction = getIntent().getStringExtra(EXTRA_QUICK_ACTION);
        if (validQuickAction(quickAction)) { localUrl += "?quick=" + quickAction; setQuickWindow(true); }
        if (fragment != null && fragment.matches("invite=[a-f0-9]{64}")) localUrl += "#" + fragment;
        web.loadUrl(localUrl);
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent); setIntent(intent);
        String quickAction = intent.getStringExtra(EXTRA_QUICK_ACTION);
        if (validQuickAction(quickAction)) { pendingQuickAction = quickAction; setQuickWindow(true); deliverQuickAction(); }
        else if (Intent.ACTION_MAIN.equals(intent.getAction())) { pendingQuickAction = null; setQuickWindow(false); web.evaluateJavascript("typeof window.ssukssukOpenMain === 'function' && window.ssukssukOpenMain()", null); }
        Uri uri = intent.getData();
        if (uri != null && "https".equals(uri.getScheme()) && SITE_HOST.equals(uri.getHost()) && uri.getFragment() != null && uri.getFragment().matches("invite=[a-f0-9]{64}")) {
            web.evaluateJavascript("typeof window.ssukssukJoin === 'function' && window.ssukssukJoin(" + JSONObject.quote(uri.toString()) + ")", null);
        }
    }
    private void deliverQuickAction() {
        if (pendingQuickAction == null || web == null) return;
        final String action = pendingQuickAction;
        web.evaluateJavascript("typeof window.ssukssukQuick === 'function' ? window.ssukssukQuick(" + JSONObject.quote(action) + ") : false", value -> { if ("true".equals(value) && action.equals(pendingQuickAction)) pendingQuickAction = null; });
    }
    private void setQuickWindow(boolean enabled) {
        if (enabled) { getWindow().addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND); getWindow().setDimAmount(0.28f); }
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
    }
    private void openPublicLink(Uri uri) {
        String host = uri.getHost();
        boolean medical = host != null && (host.endsWith(".nhs.uk") || host.equals("www.rch.org.au") || host.equals("www.healthychildren.org") || host.equals("medlineplus.gov") || host.equals("www.who.int") || host.equals("www.nmc.or.kr") || host.equals("www.e-gen.or.kr") || host.equals("nip.kdca.go.kr"));
        boolean dial = "tel".equals(uri.getScheme()) && "119".equals(uri.getSchemeSpecificPart());
        if (("https".equals(uri.getScheme()) && medical && uri.getUserInfo() == null) || dial) {
            try { startActivity(new Intent(dial ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, uri)); }
            catch (android.content.ActivityNotFoundException ignored) { android.widget.Toast.makeText(MainActivity.this,"열 수 있는 앱을 확인해주세요",android.widget.Toast.LENGTH_LONG).show(); }
        }
    }
    private class PublicLinkBridge {
        @JavascriptInterface public void open(String url) {
            if (url == null || url.length() > 2000) return;
            runOnUiThread(() -> openPublicLink(Uri.parse(url)));
        }
    }
    private class WidgetBridge {
        @JavascriptInterface public boolean isPinSupported() { return AppWidgetManager.getInstance(MainActivity.this).isRequestPinAppWidgetSupported(); }
        @JavascriptInterface public void requestPin() { runOnUiThread(() -> { AppWidgetManager manager = AppWidgetManager.getInstance(MainActivity.this); if (manager.isRequestPinAppWidgetSupported()) manager.requestPinAppWidget(new ComponentName(MainActivity.this, QuickRecordWidget.class), null, null); }); }
        @JavascriptInterface public void setQuickMode(boolean enabled) { runOnUiThread(() -> setQuickWindow(enabled)); }
        @JavascriptInterface public void finishQuick() { runOnUiThread(() -> finish()); }
        @JavascriptInterface public void openMain() { runOnUiThread(() -> { getIntent().removeExtra(EXTRA_QUICK_ACTION); pendingQuickAction = null; setQuickWindow(false); }); }
    }
    @Override protected void onStart() { super.onStart(); if (voice != null) voice.setForeground(true); }
    @Override protected void onStop() { if (voice != null) voice.setForeground(false); super.onStop(); }
    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == VoiceInput.PERMISSION_REQUEST && voice != null) voice.permissionResult(results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED);
    }
    @Override protected void onDestroy() { if (voice != null) { voice.release(); voice = null; } if (web != null) { web.stopLoading(); web.removeJavascriptInterface("AndroidWidget"); web.removeJavascriptInterface("AndroidBackup"); web.removeJavascriptInterface("AndroidVoice"); web.removeJavascriptInterface("AndroidLinks"); web.destroy(); web = null; } super.onDestroy(); }
    private class BackupBridge {
        @JavascriptInterface public void shareText(String text) {
            Uri uri = Uri.parse(text);
            if (!"https".equals(uri.getScheme()) || !SITE_HOST.equals(uri.getHost()) || text.length() > 2000) return;
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("text/plain"); intent.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(intent, "가족 초대 링크 공유"));
            });
        }
        @JavascriptInterface public void exportJson(String json) {
            if (json.length() > 10 * 1024 * 1024) return;
            runOnUiThread(() -> {
                pendingBackup = json;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE); intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, "ssukssuk-backup.json");
                startActivityForResult(intent, 102);
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 101 && fileCallback != null) {
            fileCallback.onReceiveValue(result == RESULT_OK && data != null ? new Uri[]{data.getData()} : null);
            fileCallback = null;
        }
        if (request == 102 && result == RESULT_OK && data != null && pendingBackup != null) {
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                if (out != null) out.write(pendingBackup.getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) { android.widget.Toast.makeText(this,"백업 저장에 실패했어요",android.widget.Toast.LENGTH_LONG).show(); }
        }
        if (request == 102) pendingBackup = null;
    }
    @Override public void onBackPressed() {
        if (web == null || isFinishing()) return;
        web.evaluateJavascript("typeof window.ssukssukBack === 'function' && window.ssukssukBack()", value -> {
            if (web == null || isFinishing()) return;
            if (!"true".equals(value)) {
                if (web.canGoBack()) web.goBack(); else MainActivity.super.onBackPressed();
            }
        });
    }
}
