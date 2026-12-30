package br.xnexus.minibloxpet;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** Páginas do próprio app e a única saída delas para a internet: só leitura, só do que monta um avatar. */
final class Local extends WebViewClient {
    static final String BASE = "https://appassets.androidplatform.net/";
    private static final Pattern[] READ = {
        Pattern.compile("^https://avatar\\.roblox\\.com/v\\d/avatar/users/\\d+.*"),
        Pattern.compile("^https://avatar\\.roblox\\.com/v\\d/users/\\d+/avatar.*"),
        Pattern.compile("^https://users\\.roblox\\.com/v1/users/authenticated$"),
        Pattern.compile("^https://assetdelivery\\.roblox\\.com/v[12]/asset.*"),
        Pattern.compile("^https://[a-z0-9-]+\\.rbxcdn\\.com/.*"),
    };
    private static final Pattern ROBLOX = Pattern.compile("^https://[a-z]+\\.roblox\\.com/.*");
    private static final Pattern FORMAT = Pattern.compile("^avatar_meshpart_(head|accessory)$");
    private static final Pattern TOPIC = Pattern.compile("^mbp[0-9a-f]{32}$"), LISTEN = Pattern.compile("^" + Pattern.quote(Links.RELAY) + "mbp[0-9a-f]{32}/json(\\?poll=1&since=all&sched=1)?$");
    private final Context context;

    Local(Context context) { this.context = context.getApplicationContext(); }

    static void prepare(WebView web) {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
    }

    @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return !url.startsWith(BASE); }

    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        if (LISTEN.matcher(uri.toString()).matches() && "GET".equals(request.getMethod())) return null; // ouve o PC: o WebView abre direto
        if (!uri.toString().startsWith(BASE)) return text(403, "bloqueado pelo app");
        String path = uri.getPath() == null ? "" : uri.getPath();
        try {
            if (path.startsWith("/app/") && !path.contains("..")) {
                String name = path.substring(5);
                return new WebResourceResponse(mime(name), "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), context.getAssets().open("web/" + name));
            }
            if (path.equals("/net")) return read(uri.getQueryParameter("u"), uri.getQueryParameter("f"));
            if (path.equals("/me")) return read("https://users.roblox.com/v1/users/authenticated", null);
            if (path.equals("/user")) return json(findUser(uri.getQueryParameter("name")));
            if (path.equals("/send")) return send(uri.getQueryParameter("t"), uri.getQueryParameter("m"), uri.getQueryParameter("d"));
            if (path.equals("/photo")) return photo(uri.getQueryParameter("id"));
            if (path.equals("/update")) return Links.UPDATE.isEmpty() ? text(404, "") : answer(open(Links.UPDATE, null));
            return text(404, "nada aqui");
        } catch (Exception e) {
            return text(503, String.valueOf(e.getMessage()));
        }
    }

    private static boolean allowed(String url) {
        if (url == null) return false;
        for (Pattern p : READ) if (p.matcher(url).matches()) return true;
        return false;
    }

    private static WebResourceResponse read(String url, String format) throws IOException {
        for (int hop = 0; hop < 5; hop++) {
            if (!allowed(url)) return text(403, "bloqueado pelo app");
            HttpURLConnection c = null;
            int status = 0;
            for (int n = 0; n < 4; n++) {
                c = open(url, format);
                status = c.getResponseCode();
                if (status != 429 && status < 500) break;
                c.disconnect();
                try { Thread.sleep(800L * (n + 1)); } catch (InterruptedException e) { break; }
            }
            String next = c.getHeaderField("Location");
            if (status < 300 || status >= 400 || next == null) return answer(c);
            c.disconnect();
            url = new URL(new URL(url), next).toString(); // cada parada passa pela mesma lista
        }
        return text(508, "voltas demais");
    }

    /** A sessão do Roblox só vai para endereços do Roblox. */
    private static HttpURLConnection open(String url, String format) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(url.equals(Links.UPDATE));
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        if (ROBLOX.matcher(url).matches()) {
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) c.setRequestProperty("Cookie", cookie);
        }
        if (format != null && FORMAT.matcher(format).matches()) c.setRequestProperty("Roblox-AssetFormat", format);
        return c;
    }

    private static WebResourceResponse answer(HttpURLConnection c) throws IOException {
        int status = c.getResponseCode();
        if (ROBLOX.matcher(c.getURL().toString()).matches()) {
            Map<String, List<String>> head = c.getHeaderFields();
            for (String key : head.keySet()) if ("Set-Cookie".equalsIgnoreCase(key))
                for (String value : head.get(key)) CookieManager.getInstance().setCookie(c.getURL().toString(), value);
        }
        InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
        byte[] body = in == null ? new byte[0] : bytes(in);
        c.disconnect();
        String type = c.getContentType();
        type = type == null ? "application/octet-stream" : type.split(";")[0].trim();
        return new WebResourceResponse(type, null, status == 204 || status == 304 || (status >= 300 && status < 400) ? 200 : status, "Roblox", Collections.<String, String>emptyMap(), new ByteArrayInputStream(body));
    }

    private static byte[] bytes(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
        in.close();
        return out.toByteArray();
    }

    private static String findUser(String name) throws Exception {
        if (name == null || !name.matches("\\w{3,20}")) return "{\"error\":\"Nome de usuário inválido.\"}";
        HttpURLConnection c = (HttpURLConnection) new URL("https://users.roblox.com/v1/usernames/users").openConnection();
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("Content-Type", "application/json");
        JSONObject ask = new JSONObject().put("usernames", new JSONArray().put(name)).put("excludeBannedUsers", false);
        OutputStream out = c.getOutputStream();
        out.write(ask.toString().getBytes("UTF-8"));
        out.close();
        if (c.getResponseCode() != 200) return new JSONObject().put("error", "Não consegui procurar o usuário (erro " + c.getResponseCode() + ").").toString();
        JSONArray data = new JSONObject(new String(bytes(c.getInputStream()), "UTF-8")).getJSONArray("data");
        return data.length() == 0 ? new JSONObject().put("error", "Usuário \"" + name + "\" não encontrado.").toString() : data.getJSONObject(0).toString();
    }

    /** Avisa o PC de um cuidado. O texto já vem criptografado da página. */
    private static WebResourceResponse send(String topic, String body, String delay) throws Exception {
        if (topic == null || !TOPIC.matcher(topic).matches() || body == null || !body.matches("[A-Za-z0-9+/=]{20,3500}")) return text(400, "");
        HttpURLConnection c = (HttpURLConnection) new URL(Links.RELAY + topic).openConnection();
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("Content-Type", "text/plain");
        c.setRequestProperty("Firebase", "no");
        if ("71h".equals(delay)) c.setRequestProperty("Delay", delay);
        OutputStream out = c.getOutputStream();
        out.write(body.getBytes("UTF-8"));
        out.close();
        int status = c.getResponseCode();
        c.disconnect();
        return text(status == 200 ? 200 : 502, String.valueOf(status));
    }

    private static WebResourceResponse photo(String id) throws Exception {
        if (id == null || !id.matches("\\d+")) return text(400, "");
        HttpURLConnection c = open("https://thumbnails.roblox.com/v1/users/avatar?userIds=" + id + "&size=420x420&format=Png&isCircular=false", null);
        String url = new JSONObject(new String(bytes(c.getInputStream()), "UTF-8")).getJSONArray("data").getJSONObject(0).getString("imageUrl");
        return read(url, null);
    }

    private static WebResourceResponse json(String body) { return make("application/json", 200, body); }
    private static WebResourceResponse text(int status, String body) { return make("text/plain", status, body); }
    private static WebResourceResponse make(String type, int status, String body) {
        try {
            return new WebResourceResponse(type, "utf-8", status, "Zanza", Collections.<String, String>emptyMap(), new ByteArrayInputStream(body.getBytes("UTF-8")));
        } catch (java.io.UnsupportedEncodingException e) { throw new IllegalStateException(e); }
    }

    private static String mime(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".js")) return "text/javascript";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".jpg")) return "image/jpeg";
        if (name.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    // ---- abrir coisas fora do app ----
    static void openMap(Context context, String name) {
        String id = Links.map(name);
        if (id == null) return;
        if (!view(context, "roblox://experiences/start?placeId=" + id)) view(context, "https://www.roblox.com/games/start?placeId=" + id);
    }
    static boolean view(Context context, String url) {
        try {
            context.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (ActivityNotFoundException e) { return false; }
    }
}
