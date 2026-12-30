package br.xnexus.minibloxpet;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.HashMap;
import java.util.Map;

/** Avisos de mensagem, só com a permissão da pessoa. Nada é guardado nem enviado: o texto passa direto para o balão. */
public final class NoticeService extends NotificationListenerService {
    private static final Map<String, String> APPS = new HashMap<String, String>();
    static {
        String[] list = { "com.whatsapp", "WhatsApp", "com.whatsapp.w4b", "WhatsApp", "com.instagram.android", "Instagram", "org.telegram.messenger", "Telegram", "com.discord", "Discord",
            "com.facebook.orca", "Messenger", "com.google.android.apps.messaging", "Mensagens", "com.snapchat.android", "Snapchat", "com.roblox.client", "Roblox", "com.google.android.gm", "Gmail", "com.zhiliaoapp.musically", "TikTok" };
        for (int i = 0; i < list.length; i += 2) APPS.put(list[i], list[i + 1]);
    }
    private String last = "";
    private long lastAt;

    @Override public void onNotificationPosted(StatusBarNotification s) {
        try {
            if (!PetService.prefs(this).getBoolean("notices", false) || s.getPackageName().equals(getPackageName())) return;
            Notification n = s.getNotification();
            boolean call = Notification.CATEGORY_CALL.equals(n.category);
            if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || (s.isOngoing() && !call)) return;
            if (!call && !Notification.CATEGORY_MESSAGE.equals(n.category) && !Notification.CATEGORY_EMAIL.equals(n.category) && !APPS.containsKey(s.getPackageName())) return;
            Bundle e = n.extras;
            String app = name(s.getPackageName()), who = string(e, Notification.EXTRA_TITLE), text = string(e, Notification.EXTRA_TEXT);
            if (!PetService.prefs(this).getBoolean("noticeText", false)) text = "";
            if (call) text = "Está ligando";
            String key = s.getKey() + who + text;
            long now = System.currentTimeMillis();
            if (key.equals(last) && now - lastAt < 4000) return;
            last = key;
            lastAt = now;
            PlayActivity room = PlayActivity.current;
            if (room != null) room.notice(app, who, text, n.contentIntent);
            else if (PetService.current != null) PetService.current.notice(app, who, text, n.contentIntent);
        } catch (RuntimeException e) { /* aviso fora do comum: deixa passar */ }
    }
    @Override public void onNotificationRemoved(StatusBarNotification s) { }

    private static String string(Bundle e, String key) { CharSequence c = e.getCharSequence(key); return c == null ? "" : c.toString(); }
    private String name(String pack) {
        if (APPS.containsKey(pack)) return APPS.get(pack);
        try { return getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pack, 0)).toString(); } catch (Exception e) { return "celular"; }
    }
}
