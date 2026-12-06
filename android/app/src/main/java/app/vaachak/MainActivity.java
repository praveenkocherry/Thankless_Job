package app.vaachak;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.webkit.*;
import androidx.core.content.FileProvider;
import java.io.File;

public class MainActivity extends Activity {
    static final String URL = "https://praveenkocherry.github.io/Thankless_Job/vaachak/";
    static MainActivity self;
    WebView web;
    ValueCallback<Uri[]> chooser;
    Uri camUri;
    final Handler ui = new Handler(Looper.getMainLooper());

    static void js(String code) {
        MainActivity a = self;
        if (a != null && a.web != null) a.ui.post(() -> a.web.evaluateJavascript("try{" + code + "}catch(e){}", null));
    }

    class Bridge {
        @JavascriptInterface public boolean available() { return true; }
        @JavascriptInterface public void begin() {
            TtsService.wantRun = true;
            Intent i = new Intent(MainActivity.this, TtsService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
        }
        @JavascriptInterface public void speak(String id, String text, float rate) {
            ui.post(() -> { if (TtsService.inst != null) TtsService.inst.speak(id, text, rate); else TtsService.early.add(new String[]{id, text, String.valueOf(rate)}); });
        }
        @JavascriptInterface public void stop() { ui.post(() -> { TtsService.early.clear(); if (TtsService.inst != null) TtsService.inst.stopSpeech(); }); }
        @JavascriptInterface public boolean isSpeaking() { TtsService s = TtsService.inst; return s != null && s.speaking(); }
        @JavascriptInterface public void end() {
            TtsService.wantRun = false;
            ui.post(() -> stopService(new Intent(MainActivity.this, TtsService.class)));
        }
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        self = this;
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.CAMERA}, 1);
        else if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[]{Manifest.permission.CAMERA}, 1);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Bridge(), "AndroidTTS");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("praveenkocherry.github.io".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                try {
                    Intent i;
                    if (p.isCaptureEnabled()) {
                        File f = new File(getCacheDir(), "cam" + System.currentTimeMillis() + ".jpg");
                        camUri = FileProvider.getUriForFile(MainActivity.this, "app.vaachak.files", f);
                        i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, camUri).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    } else {
                        camUri = null;
                        boolean imgOnly = p.getAcceptTypes() != null && p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0] != null && p.getAcceptTypes()[0].startsWith("image/");
                        i = new Intent(MainActivity.this, FileBrowserActivity.class).putExtra("tab", imgOnly ? "images" : "docs").putExtra("multiple", p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                    }
                    startActivityForResult(i, 7);
                } catch (Exception e) { chooser = null; return false; }
                return true;
            }
        });
        if (b != null) web.restoreState(b); else web.loadUrl(URL);
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        if (req == 7 && chooser != null) {
            Uri[] r = null;
            if (res == RESULT_OK) {
                if (camUri != null) r = new Uri[]{camUri};
                else r = parseUris(d);
            }
            chooser.onReceiveValue(r); chooser = null;
        }
    }
    static Uri[] parseUris(Intent d) {
        if (d == null) return null;
        if (d.getClipData() != null) {
            Uri[] u = new Uri[d.getClipData().getItemCount()];
            for (int i = 0; i < u.length; i++) u[i] = d.getClipData().getItemAt(i).getUri();
            return u;
        }
        return d.getData() != null ? new Uri[]{d.getData()} : null;
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { if (self == this) self = null; super.onDestroy(); }
}
