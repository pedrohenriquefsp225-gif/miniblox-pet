package br.xnexus.minibloxpet;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import org.json.JSONException;
import org.json.JSONObject;

/** Painel: conta, skin, comandos, mapas e atualização. */
public final class PanelActivity extends Activity {
    private WebView web;
    private boolean wantsStart;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        Local.prepare(web);
        web.setWebViewClient(new Local(this));
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> back, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = back;
                try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 3); } catch (android.content.ActivityNotFoundException e) { picking = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.setFitsSystemWindows(true);
        web.loadUrl(Local.BASE + "app/panel.html");
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
        boolean allowed = Settings.canDrawOverlays(this);
        if (allowed) prefs().edit().putBoolean("blocked", false).apply();
        if (wantsStart && allowed) start();
        else if (wantsStart) prefs().edit().putBoolean("blocked", true).apply(); // voltou sem conseguir ligar
        wantsStart = false;
        web.evaluateJavascript("window.refresh && refresh()", null);
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private void start() {
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1);
        startService(new Intent(this, PetService.class));
    }

    private boolean listening() {
        String all = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return all != null && all.contains(getPackageName() + "/");
    }

    // Escolher o arquivo com a lista de danças.
    private ValueCallback<Uri[]> picking;
    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != 3 || picking == null) return;
        picking.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] { data.getData() } : null);
        picking = null;
    }

    private SharedPreferences prefs() { return PetService.prefs(this); }

    private final class Bridge {
        @JavascriptInterface public String state() {
            try {
                return new JSONObject().put("config", new JSONObject(prefs().getString("config", "{}"))).put("running", PetService.current != null)
                    .put("overlay", Settings.canDrawOverlays(PanelActivity.this)).put("needs", new JSONObject(prefs().getString("needs", "{}"))).put("notices", prefs().getBoolean("notices", false)).put("noticeText", prefs().getBoolean("noticeText", false)).put("listening", listening()).put("blocked", prefs().getBoolean("blocked", false)).put("android", Build.VERSION.SDK_INT).put("emotes", prefs().getString("emotes", "[]"))
                    .put("message", prefs().getString("message", "")).put("version", getPackageManager().getPackageInfo(getPackageName(), 0).versionName).toString();
            } catch (Exception e) { return "{\"config\":{}}"; }
        }
        @JavascriptInterface public void save(final String json) {
            try { new JSONObject(json); } catch (JSONException e) { return; }
            prefs().edit().putString("config", json).apply();
            runOnUiThread(new Runnable() { @Override public void run() { if (PetService.current != null) PetService.current.config(json); if (PlayActivity.current != null) PlayActivity.current.config(json); } });
        }
        @JavascriptInterface public void command(final String name) {
            if (!name.matches("anim:[0-9]+|[a-z]+[0-9]*")) return;
            runOnUiThread(new Runnable() { @Override public void run() { if (PetService.current != null) PetService.current.command(name); } });
        }
        @JavascriptInterface public void start() {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (Settings.canDrawOverlays(PanelActivity.this)) { PanelActivity.this.start(); return; }
                wantsStart = true;
                startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
            } });
        }
        @JavascriptInterface public void appInfo() { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); }
        @JavascriptInterface public void play(String name) {
            Intent i = new Intent(PanelActivity.this, PlayActivity.class);
            if (name.matches("anim:[0-9]+|[a-z]+[0-9]*")) i.putExtra("command", name);
            startActivity(i);
        }
        @JavascriptInterface public String dances() { return prefs().getString("dances", "[]"); }
        @JavascriptInterface public void saveDances(String json) {
            try { new org.json.JSONArray(json); } catch (JSONException e) { return; }
            prefs().edit().putString("dances", json).apply();
            runOnUiThread(new Runnable() { @Override public void run() { if (PetService.current != null) PetService.current.reload(); } });
        }
        @JavascriptInterface public void notices(boolean on, boolean text) {
            prefs().edit().putBoolean("notices", on).putBoolean("noticeText", text).apply();
            if (on && !listening()) startActivity(new Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS"));
        }
        @JavascriptInterface public void stop() { stopService(new Intent(PanelActivity.this, PetService.class)); }
        @JavascriptInterface public void login() { startActivity(new Intent(PanelActivity.this, LoginActivity.class)); }
        @JavascriptInterface public void logout() {
            runOnUiThread(new Runnable() { @Override public void run() {
                CookieManager.getInstance().removeAllCookies(new ValueCallback<Boolean>() {
                    @Override public void onReceiveValue(Boolean done) { CookieManager.getInstance().flush(); startActivity(new Intent(PanelActivity.this, LoginActivity.class)); }
                });
            } });
        }
        @JavascriptInterface public void map(String name) { Local.openMap(PanelActivity.this, name); }
        @JavascriptInterface public void community() { Local.view(PanelActivity.this, Links.COMMUNITY); }
        @JavascriptInterface public void discord() { Local.view(PanelActivity.this, Links.DISCORD); }
        @JavascriptInterface public void site() { Local.view(PanelActivity.this, Links.SITE); }
        @JavascriptInterface public void download(String url) { if (url.startsWith("https://github.com/")) Local.view(PanelActivity.this, url); }
    }
}
