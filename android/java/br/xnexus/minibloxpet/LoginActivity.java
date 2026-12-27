package br.xnexus.minibloxpet;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Página oficial de entrada do Roblox. O app não lê nem guarda a senha. */
public final class LoginActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return !url.startsWith("https://"); }
            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) { check(url); }
            @Override public void onPageFinished(WebView view, String url) { check(url); }
        });
        setContentView(web);
        web.setFitsSystemWindows(true);
        web.loadUrl("https://www.roblox.com/login");
    }

    private void check(String url) {
        if (isFinishing() || !url.matches("https://(www|m|web)\\.roblox\\.com/([a-z-]+/)?home.*")) return;
        CookieManager.getInstance().flush();
        if (PetService.current != null) PetService.current.reload();
        finish();
    }

    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
