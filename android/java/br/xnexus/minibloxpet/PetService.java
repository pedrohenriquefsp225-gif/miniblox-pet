package br.xnexus.minibloxpet;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** O boneco por cima dos outros apps: uma janelinha do tamanho dele, que anda pela tela. */
public final class PetService extends Service {
    static volatile PetService current;
    private static final String STOP = "parar";
    private final Handler ui = new Handler(Looper.getMainLooper());
    private WindowManager windows;
    private WebView web;
    private WindowManager.LayoutParams place;
    private LinearLayout bar;
    private float density = 1;
    private int shiftX, shiftY;
    private boolean measured;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("zanza", MODE_PRIVATE); }

    private final BroadcastReceiver screen = new BroadcastReceiver() { // tela apagada: não gasta bateria
        @Override public void onReceive(Context c, Intent i) {
            if (web == null) return;
            if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) web.onPause(); else web.onResume();
        }
    };

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && STOP.equals(intent.getAction())) { stopSelf(); return START_NOT_STICKY; }
        startForeground(7, notice());
        if (web == null) {
            if (!Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
            show();
        }
        return START_STICKY;
    }

    /** Canais de aviso existem desde o Android 8; o kit usado para compilar é mais antigo, daí a reflexão. */
    private Notification notice() {
        Notification.Builder b;
        try {
            Class<?> type = Class.forName("android.app.NotificationChannel");
            Object channel = type.getConstructor(String.class, CharSequence.class, int.class).newInstance("boneco", "Boneco na tela", 2);
            NotificationManager.class.getMethod("createNotificationChannel", type).invoke(getSystemService(NOTIFICATION_SERVICE), channel);
            b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(this, "boneco");
        } catch (Exception e) { b = new Notification.Builder(this); }
        int fixed = 0x04000000; // FLAG_IMMUTABLE
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, PanelActivity.class), fixed);
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, PetService.class).setAction(STOP), fixed);
        return b.setSmallIcon(R.drawable.aviso).setContentTitle("O MiniBlox Pet está na tela").setContentText("Toque para abrir o painel").setContentIntent(open)
            .addAction(new Notification.Action.Builder(null, "Tirar da tela", stop).build()).setOngoing(true).setColor(0xffff3478).build();
    }

    private WindowManager.LayoutParams layer(int w, int h, int flags) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, 2038 /* TYPE_APPLICATION_OVERLAY */,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | flags, PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.LEFT;
        return p;
    }

    private void show() {
        windows = (WindowManager) getSystemService(WINDOW_SERVICE);
        density = getResources().getDisplayMetrics().density;
        web = new WebView(this);
        Local.prepare(web);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new Local(this));
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                int a = e.getActionMasked();
                String kind = a == MotionEvent.ACTION_DOWN ? "down" : a == MotionEvent.ACTION_MOVE ? "move" : a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL ? "up" : null;
                if (kind != null) js("zanza.touch('" + kind + "'," + e.getRawX() / density + "," + e.getRawY() / density + ")");
                return true;
            }
        });
        place = layer(px(160), px(160), 0);
        place.x = px(100);
        place.y = px(200);
        windows.addView(web, place);
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        registerReceiver(screen, f);
        current = this;
        prefs(this).edit().putString("message", "").apply();
        web.loadUrl(Local.BASE + "app/pet.html");
    }

    private int px(float dp) { return Math.round(dp * density); }
    private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

    void config(String json) { js("zanza.config(" + json + ")"); }
    void command(String name) { js("zanza.command('" + name + "')"); }
    void reload() { ui.post(new Runnable() { @Override public void run() { if (web != null) web.reload(); } }); }

    /** Área livre da tela, em dp: sem a barra de cima e a de navegação. */
    private String area() {
        Point p = new Point();
        windows.getDefaultDisplay().getRealSize(p);
        boolean tall = p.y >= p.x;
        int top = size("status_bar_height"), bottom = tall ? size("navigation_bar_height") : 0;
        return "{\"x\":0,\"y\":" + top / density + ",\"width\":" + p.x / density + ",\"height\":" + (p.y - top - bottom) / density + "}";
    }
    private int size(String name) {
        int id = getResources().getIdentifier(name, "dimen", "android");
        return id > 0 ? getResources().getDimensionPixelSize(id) : 0;
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        hideBar();
        if (web != null) js("zanza.area(" + area() + ")");
    }

    private void move(int x, int y, int side) {
        if (web == null || !web.isAttachedToWindow()) return;
        if (!measured && web.getWidth() > 0) { // alguns aparelhos contam a posição a partir da barra de cima
            int[] at = new int[2];
            web.getLocationOnScreen(at);
            shiftX = at[0] - place.x;
            shiftY = at[1] - place.y;
            measured = true;
        }
        place.x = x - shiftX;
        place.y = y - shiftY;
        place.width = place.height = side;
        windows.updateViewLayout(web, place);
    }

    // ---- botões que abrem com um toque nele ----
    private final Runnable closeBar = new Runnable() { @Override public void run() { hideBar(); } };
    private void hideBar() {
        ui.removeCallbacks(closeBar);
        if (bar != null) windows.removeView(bar);
        bar = null;
    }
    private void showBar(int x, int y) {
        hideBar();
        bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setPadding(px(6), px(6), px(6), px(6));
        GradientDrawable back = new GradientDrawable();
        back.setColor(0xf217111a);
        back.setCornerRadius(px(16));
        bar.setBackground(back);
        String[][] rows = { { "Dançar", "dance", "Sentar", "chair", "Dormir", "sleep" }, { "6º Andar", "map", "Painel", "panel", "Tirar", "stop" } };
        for (String[] row : rows) {
            LinearLayout line = new LinearLayout(this);
            for (int i = 0; i < row.length; i += 2) {
                final String action = row[i + 1];
                TextView t = new TextView(this);
                t.setText(row[i]);
                t.setTextColor("map".equals(action) ? 0xffc6ff3d : Color.WHITE);
                t.setTextSize(15);
                t.setGravity(Gravity.CENTER);
                t.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { hideBar(); act(action); } });
                line.addView(t, new LinearLayout.LayoutParams(px(84), px(48)));
            }
            bar.addView(line);
        }
        bar.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) { if (e.getAction() == MotionEvent.ACTION_OUTSIDE) hideBar(); return false; }
        });
        int w = px(264), h = px(108);
        Point p = new Point();
        windows.getDefaultDisplay().getRealSize(p);
        WindowManager.LayoutParams at = layer(w, h, WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH);
        at.x = Math.max(px(8), Math.min(p.x - w - px(8), x - w / 2)) - shiftX;
        at.y = Math.max(px(40), Math.min(p.y - h - px(60), y - h)) - shiftY;
        windows.addView(bar, at);
        ui.postDelayed(closeBar, 6000);
    }
    private void act(String action) {
        if ("map".equals(action)) Local.openMap(this, "sexto");
        else if ("panel".equals(action)) startActivity(new Intent(this, PanelActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        else if ("stop".equals(action)) stopSelf();
        else command(action);
    }

    @Override public void onDestroy() {
        current = null;
        if (web != null) {
            hideBar();
            unregisterReceiver(screen);
            windows.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private final class Bridge {
        @JavascriptInterface public String start() {
            try { return new JSONObject().put("config", new JSONObject(prefs(PetService.this).getString("config", "{}"))).put("area", new JSONObject(area())).toString(); }
            catch (Exception e) { return "{\"config\":{},\"area\":" + area() + "}"; }
        }
        @JavascriptInterface public void move(final int x, final int y, final int side) { ui.post(new Runnable() { @Override public void run() { PetService.this.move(x, y, side); } }); }
        @JavascriptInterface public void bar(final int x, final int y) { ui.post(new Runnable() { @Override public void run() { if (web != null) showBar(x, y); } }); }
        @JavascriptInterface public void emotes(String json) { prefs(PetService.this).edit().putString("emotes", json).apply(); }
        @JavascriptInterface public void message(String text) { prefs(PetService.this).edit().putString("message", text).apply(); }
    }
}
