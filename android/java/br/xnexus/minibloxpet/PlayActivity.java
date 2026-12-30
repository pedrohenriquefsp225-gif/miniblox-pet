package br.xnexus.minibloxpet;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** O boneco dentro do próprio app: não precisa da permissão de sobrepor. */
public final class PlayActivity extends Activity {
    private WebView web;
    private FrameLayout room;
    private TextView note;
    private LinearLayout keys;
    private float density = 1;
    private boolean floating;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        density = getResources().getDisplayMetrics().density;
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setFitsSystemWindows(true);
        page.setBackgroundColor(0xff17111a);
        room = new FrameLayout(this);
        room.setBackgroundColor(0xffff3478);
        note = new TextView(this);
        note.setTextColor(0xff17111a);
        note.setTextSize(17);
        note.setGravity(Gravity.CENTER);
        note.setPadding(px(24), px(28), px(24), 0);
        room.addView(note, new FrameLayout.LayoutParams(-1, -2));
        page.addView(room, new LinearLayout.LayoutParams(-1, 0, 1));
        keys = new LinearLayout(this);
        keys.setOrientation(LinearLayout.VERTICAL);
        page.addView(keys);
        String[][] rows = { { "Janelinha por cima dos apps", "float" }, { "Dançar", "dance", "Sentar", "chair", "Dormir", "sleep" }, { "Escalar", "climb", "6º Andar", "map", "Voltar", "back" } };
        for (String[] row : rows) {
            LinearLayout line = new LinearLayout(this);
            for (int i = 0; i < row.length; i += 2) {
                final String action = row[i + 1];
                TextView t = new TextView(this);
                t.setText(row[i]);
                t.setTextSize(16);
                t.setGravity(Gravity.CENTER);
                t.setTextColor("float".equals(action) ? 0xff17111a : "map".equals(action) ? 0xffc6ff3d : Color.WHITE);
                GradientDrawable back = new GradientDrawable();
                back.setColor("float".equals(action) ? 0xffc6ff3d : 0xff33283a);
                back.setCornerRadius(px(12));
                t.setBackground(back);
                t.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { act(action); } });
                LinearLayout.LayoutParams at = new LinearLayout.LayoutParams(0, px(50), 1);
                at.setMargins(px(4), px(4), px(4), px(4));
                line.addView(t, at);
            }
            keys.addView(line);
        }
        setContentView(page);
        room.post(new Runnable() { @Override public void run() { open(); } }); // só depois de saber o tamanho do quarto
        room.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                if (web != null && (r - l != or - ol || b - t != ob - ot)) js("window.zanza&&zanza.area(" + area() + ")");
            }
        });
    }

    private void open() {
        if (isFinishing() || web != null) return;
        web = new WebView(this);
        Local.prepare(web);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebViewClient(new Local(this));
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                int a = e.getActionMasked();
                String kind = a == MotionEvent.ACTION_DOWN ? "down" : a == MotionEvent.ACTION_MOVE ? "move" : a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL ? "up" : null;
                int[] at = new int[2];
                room.getLocationOnScreen(at);
                if (kind != null) js("zanza.touch('" + kind + "'," + (e.getRawX() - at[0]) / density + "," + (e.getRawY() - at[1]) / density + ")");
                return true;
            }
        });
        room.addView(web, new FrameLayout.LayoutParams(px(160), px(160)));
        web.loadUrl(Local.BASE + "app/pet.html");
    }

    private int px(float dp) { return Math.round(dp * density); }
    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }
    private String area() { return "{\"x\":0,\"y\":0,\"width\":" + room.getWidth() / density + ",\"height\":" + room.getHeight() / density + "}"; }
    private void act(String action) {
        if ("back".equals(action)) finish();
        else if ("float".equals(action)) shrink();
        else if ("map".equals(action)) Local.openMap(this, "sexto");
        else js("zanza.command('" + action + "')");
    }

    /** Janela flutuante do próprio Android, a mesma dos vídeos. Não usa a permissão de sobrepor. */
    private void shrink() {
        if (floating || web == null) return;
        try {
            Class<?> type = Class.forName("android.app.PictureInPictureParams"), make = Class.forName("android.app.PictureInPictureParams$Builder");
            Object builder = make.getConstructor().newInstance();
            make.getMethod("setAspectRatio", android.util.Rational.class).invoke(builder, new android.util.Rational(3, 4));
            floating = Boolean.TRUE.equals(Activity.class.getMethod("enterPictureInPictureMode", type).invoke(this, make.getMethod("build").invoke(builder)));
        } catch (Exception e) { floating = false; }
        if (!floating) note.setText("Este celular não deixou abrir a janelinha. Veja se \"Picture-in-picture\" está ligado nas informações do app.");
        else dress(true);
    }
    private void dress(boolean small) {
        keys.setVisibility(small ? View.GONE : View.VISIBLE);
        note.setVisibility(small ? View.GONE : View.VISIBLE);
    }
    // Chamado pelo Android 7 ou mais novo quando a janelinha abre ou fecha.
    public void onPictureInPictureModeChanged(boolean small) { floating = small; dress(small); }
    @Override protected void onUserLeaveHint() { super.onUserLeaveHint(); if (!isFinishing()) shrink(); } // saiu do app: continua na janelinha
    @Override protected void onStop() { super.onStop(); if (web != null) web.onPause(); floating = false; }

    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null && !floating) web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { if (web != null) { room.removeView(web); web.destroy(); web = null; } super.onDestroy(); }

    private final class Bridge {
        @JavascriptInterface public String start() {
            try { return new JSONObject().put("config", new JSONObject(PetService.prefs(PlayActivity.this).getString("config", "{}"))).put("area", new JSONObject(area())).toString(); }
            catch (Exception e) { return "{\"config\":{},\"area\":" + area() + "}"; }
        }
        @JavascriptInterface public void move(final int x, final int y, final int side) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (web == null) return;
                if (web.getLayoutParams().width != side) { web.getLayoutParams().width = web.getLayoutParams().height = side; web.requestLayout(); }
                web.setTranslationX(x);
                web.setTranslationY(y);
            } });
        }
        @JavascriptInterface public void bar(int x, int y) { runOnUiThread(new Runnable() { @Override public void run() { js("zanza.command('wave')"); } }); }
        @JavascriptInterface public void emotes(String json) { PetService.prefs(PlayActivity.this).edit().putString("emotes", json).apply(); }
        @JavascriptInterface public void message(final String text) { runOnUiThread(new Runnable() { @Override public void run() { note.setText(text); } }); }
    }
}
