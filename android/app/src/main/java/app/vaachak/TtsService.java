package app.vaachak;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.*;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;

/** Foreground service that owns the phone's own text-to-speech engine, so reading continues with the screen locked. */
public class TtsService extends Service {
    static TtsService inst;
    static boolean wantRun;
    /** Sentences that arrive before the service has finished starting are kept here, not dropped. */
    static final ArrayList<String[]> early = new ArrayList<>();
    TextToSpeech tts;
    boolean ready;
    PowerManager.WakeLock wl;
    final ArrayList<String[]> pending = new ArrayList<>();
    volatile int outstanding = 0;

    @Override public void onCreate() {
        super.onCreate();
        inst = this;
        pending.addAll(early); early.clear();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "vaachak:tts");
        tts = new TextToSpeech(this, status -> {
            ready = status == TextToSpeech.SUCCESS;
            if (ready) {
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { MainActivity.js("__vkTts('" + id + "','start')"); }
                    @Override public void onDone(String id) { outstanding--; MainActivity.js("__vkTts('" + id + "','end')"); }
                    @Override public void onError(String id) { outstanding--; MainActivity.js("__vkTts('" + id + "','error')"); }
                    @Override public void onStop(String id, boolean interrupted) { outstanding--; }
                });
                ArrayList<String[]> todo = new ArrayList<>(pending); pending.clear();
                for (String[] p : todo) doSpeak(p[0], p[1], Float.parseFloat(p[2]));
            }
        });
    }

    @Override public int onStartCommand(Intent i, int flags, int startId) {
        String ch = "vaachak_reading";
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(ch, "Reading", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, ch).setContentTitle("Vaachak is reading").setContentText("Tap to open").setSmallIcon(android.R.drawable.ic_media_play).setContentIntent(open).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else startForeground(1, n);
        if (!wl.isHeld()) wl.acquire(6 * 60 * 60 * 1000L);
        return START_NOT_STICKY;
    }

    void doSpeak(String id, String text, float rate) {
        tts.setSpeechRate(rate);
        outstanding++;
        tts.speak(text, TextToSpeech.QUEUE_ADD, null, id);
    }
    void speak(String id, String text, float rate) {
        if (!ready) { pending.add(new String[]{id, text, String.valueOf(rate)}); return; }
        doSpeak(id, text, rate);
    }
    void stopSpeech() { pending.clear(); if (tts != null) tts.stop(); outstanding = 0; }
    boolean speaking() { return outstanding > 0 || (tts != null && tts.isSpeaking()); }

    @Override public void onDestroy() {
        if (tts != null) { tts.stop(); tts.shutdown(); }
        if (wl != null && wl.isHeld()) wl.release();
        inst = null;
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }
}
