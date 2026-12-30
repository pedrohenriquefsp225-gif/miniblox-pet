package br.xnexus.minibloxpet;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Rational;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

/** O quarto dele: cuidados, danças, câmera e a janelinha flutuante. Não usa a permissão de sobrepor. */
public final class PlayActivity extends Activity {
    static volatile PlayActivity current;
    private static boolean returnToScreen; // estava solto na tela antes de entrar no quarto
    private WebView web;
    private boolean floating;
    private PermissionRequest asking;
    private volatile PendingIntent message;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        current = this;
        if (PetService.current != null) { returnToScreen = true; stopService(new Intent(this, PetService.class)); }
        web = new WebView(this);
        Local.prepare(web);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setBackgroundColor(0xff17111a);
        web.setWebViewClient(new Local(this));
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest r) { runOnUiThread(new Runnable() { @Override public void run() { camera(r); } }); }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.setFitsSystemWindows(true);
        web.loadUrl(Local.BASE + "app/room.html");
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); String c = i.getStringExtra("command"); if (c != null) command(c); }
    void command(String name) { js("window.zanza&&zanza.command('" + name + "')"); }
    void config(String json) { js("window.zanza&&zanza.config(" + json + ")"); }
    void notice(final String app, final String who, final String text, PendingIntent open) {
        message = open;
        runOnUiThread(new Runnable() { @Override public void run() { js("window.zanza&&zanza.notice(" + JSONObject.quote(app) + "," + JSONObject.quote(who) + "," + JSONObject.quote(text) + ")"); } });
    }
    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

    // Só a câmera, só para a página do próprio app e só com o sim da pessoa.
    private void camera(PermissionRequest r) {
        boolean only = Local.BASE.startsWith(r.getOrigin().toString().replaceAll("/$", "")) && r.getResources().length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r.getResources()[0]);
        if (!only) { r.deny(); return; }
        if (checkSelfPermission("android.permission.CAMERA") == PackageManager.PERMISSION_GRANTED) { r.grant(r.getResources()); return; }
        asking = r;
        requestPermissions(new String[] { "android.permission.CAMERA" }, 2);
    }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code != 2 || asking == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) asking.grant(asking.getResources()); else asking.deny();
        asking = null;
    }

    /** Janela flutuante do próprio Android, a mesma dos vídeos. */
    private boolean shrink() {
        if (floating || web == null) return floating;
        try {
            Class<?> type = Class.forName("android.app.PictureInPictureParams"), make = Class.forName("android.app.PictureInPictureParams$Builder");
            Object b = make.getConstructor().newInstance();
            make.getMethod("setAspectRatio", Rational.class).invoke(b, new Rational(3, 4));
            floating = Boolean.TRUE.equals(Activity.class.getMethod("enterPictureInPictureMode", type).invoke(this, make.getMethod("build").invoke(b)));
        } catch (Exception e) { floating = false; }
        return floating;
    }
    public void onPictureInPictureModeChanged(boolean small) { floating = small; } // o Android chama ao abrir e fechar a janelinha
    @Override protected void onUserLeaveHint() { super.onUserLeaveHint(); if (!isFinishing() && !returnToScreen && asking == null) shrink(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null && !floating) web.onPause(); super.onPause(); }
    @Override protected void onStop() {
        super.onStop();
        if (web != null) web.onPause();
        floating = false;
        if (returnToScreen) finish(); // saiu do quarto: volta a andar na tela
    }
    @Override public void finish() {
        if (returnToScreen && !isFinishing()) { returnToScreen = false; try { startService(new Intent(this, PetService.class)); } catch (IllegalStateException e) { /* app já em segundo plano */ } }
        super.finish();
    }
    @Override protected void onDestroy() { if (current == this) current = null; if (web != null) { web.destroy(); web = null; } super.onDestroy(); }

    private final class Bridge {
        @JavascriptInterface public String start() { return PetService.begin(PlayActivity.this, "{\"x\":0,\"y\":0,\"width\":360,\"height\":560}", getIntent().getStringExtra("command")); }
        @JavascriptInterface public void needs(String json) { PetService.prefs(PlayActivity.this).edit().putString("needs", json).apply(); }
        @JavascriptInterface public void emotes(String json) { PetService.prefs(PlayActivity.this).edit().putString("emotes", json).apply(); }
        @JavascriptInterface public void message(String text) { }
        @JavascriptInterface public void back() { runOnUiThread(new Runnable() { @Override public void run() { finish(); } }); }
        @JavascriptInterface public void openNotice() { PendingIntent p = message; try { if (p != null) p.send(); } catch (PendingIntent.CanceledException e) { /* a mensagem já foi embora */ } }
        @JavascriptInterface public boolean floating() {
            final boolean[] done = { false };
            final CountDownLatch wait = new CountDownLatch(1);
            runOnUiThread(new Runnable() { @Override public void run() { returnToScreen = false; done[0] = shrink(); wait.countDown(); } });
            try { wait.await(3, TimeUnit.SECONDS); } catch (InterruptedException e) { return false; }
            return done[0];
        }
        /** Guarda a foto na galeria do celular (pasta MiniBlox Pet). */
        @JavascriptInterface public boolean savePhoto(String base64) {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                String name = "MiniBloxPet_" + System.currentTimeMillis() + ".jpg";
                OutputStream out;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put("_display_name", name);
                    v.put("mime_type", "image/jpeg");
                    v.put("relative_path", "Pictures/MiniBlox Pet");
                    Uri at = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                    out = getContentResolver().openOutputStream(at);
                } else out = new FileOutputStream(new File(getExternalFilesDir("Pictures"), name));
                out.write(data);
                out.close();
                return true;
            } catch (Exception e) { return false; }
        }
    }
}
