package app.vaachak;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Size;
import android.util.TypedValue;
import android.view.*;
import android.widget.*;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.*;

/** Vaachak's own file browser: Documents and Images tabs, newest first, tick many files and add them in one go. */
public class FileBrowserActivity extends Activity {
    static final int BG = Color.BLACK, FG = Color.WHITE, DIM = 0xFFB0B0B0, YEL = 0xFFFFD60A, ROW = 0xFF161616;
    static final String[] DOC_EXT = {"pdf", "docx", "doc", "txt", "html", "htm", "epub", "odt", "rtf", "md"};

    static class Item { long id; String name; long size; long date; Uri uri; }

    boolean multiple = true, onImages = false;
    final ArrayList<Item> items = new ArrayList<>();
    final LinkedHashMap<String, Item> picked = new LinkedHashMap<>();
    ListView list; TextView msg, tabDocs, tabImgs, selAll; Button addBtn; LinearLayout permPanel;
    BaseAdapter adapter;
    final ExecutorService pool = Executors.newFixedThreadPool(3);
    final Handler ui = new Handler(Looper.getMainLooper());
    final HashMap<Long, Bitmap> thumbs = new HashMap<>();

    int dp(float v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }
    TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this); t.setText(s); t.setTextSize(sp); t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD); return t;
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        multiple = getIntent().getBooleanExtra("multiple", true);
        onImages = "images".equals(getIntent().getStringExtra("tab"));
        LinearLayout root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setBackgroundColor(BG);
        root.setPadding(0, dp(28), 0, 0);
        TextView title = text("Choose files", 24, FG, true); title.setPadding(dp(16), dp(8), dp(16), dp(8)); root.addView(title);

        LinearLayout tabs = new LinearLayout(this); tabs.setOrientation(LinearLayout.HORIZONTAL); tabs.setPadding(dp(8), 0, dp(8), dp(6));
        tabDocs = tab("Documents", false); tabImgs = tab("Images", true);
        tabs.addView(tabDocs, new LinearLayout.LayoutParams(0, dp(56), 1)); tabs.addView(tabImgs, new LinearLayout.LayoutParams(0, dp(56), 1));
        root.addView(tabs);

        selAll = text("Select all", 18, YEL, true); selAll.setPadding(dp(16), dp(10), dp(16), dp(10)); selAll.setGravity(Gravity.END);
        selAll.setOnClickListener(v -> toggleAll());
        if (multiple) root.addView(selAll);

        permPanel = new LinearLayout(this); permPanel.setOrientation(LinearLayout.VERTICAL); permPanel.setPadding(dp(20), dp(20), dp(20), dp(20)); permPanel.setVisibility(View.GONE);
        msg = text("", 18, FG, false); permPanel.addView(msg);
        Button allow = bigButton("Allow access"); allow.setOnClickListener(v -> askPermission()); permPanel.addView(allow);
        root.addView(permPanel);

        list = new ListView(this); list.setDividerHeight(dp(6)); list.setDivider(new android.graphics.drawable.ColorDrawable(BG)); list.setPadding(dp(8), 0, dp(8), 0); list.setClipToPadding(false);
        adapter = new BaseAdapter() {
            public int getCount() { return items.size(); }
            public Object getItem(int i) { return items.get(i); }
            public long getItemId(int i) { return i; }
            public View getView(int i, View v, ViewGroup p) { return rowView(items.get(i)); }
        };
        list.setAdapter(adapter);
        list.setOnItemClickListener((p, v, i, id) -> toggle(items.get(i)));
        root.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout bar = new LinearLayout(this); bar.setOrientation(LinearLayout.VERTICAL); bar.setPadding(dp(12), dp(8), dp(12), dp(14)); bar.setBackgroundColor(0xFF0B0B0B);
        addBtn = bigButton("Add files"); addBtn.setOnClickListener(v -> finishWithPicked()); bar.addView(addBtn);
        TextView other = text("Browse somewhere else", 17, YEL, true); other.setGravity(Gravity.CENTER); other.setPadding(0, dp(12), 0, dp(4));
        other.setOnClickListener(v -> systemPicker()); bar.addView(other);
        root.addView(bar);
        setContentView(root);
        refreshTabs(); updateButton();
    }

    TextView tab(String s, boolean images) {
        TextView t = text(s, 19, FG, true); t.setGravity(Gravity.CENTER);
        t.setOnClickListener(v -> { onImages = images; refreshTabs(); load(); });
        return t;
    }
    Button bigButton(String s) {
        Button bt = new Button(this); bt.setText(s); bt.setAllCaps(false); bt.setTextSize(20); bt.setTypeface(Typeface.DEFAULT_BOLD);
        bt.setTextColor(Color.BLACK); bt.setBackgroundColor(YEL); bt.setMinHeight(dp(60)); return bt;
    }
    void refreshTabs() {
        tabDocs.setBackgroundColor(onImages ? ROW : YEL); tabDocs.setTextColor(onImages ? FG : Color.BLACK);
        tabImgs.setBackgroundColor(onImages ? YEL : ROW); tabImgs.setTextColor(onImages ? Color.BLACK : FG);
    }
    @Override protected void onResume() { super.onResume(); load(); }

    boolean hasImagePerm() {
        if (Build.VERSION.SDK_INT >= 33) return checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED;
        return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }
    boolean hasDocPerm() {
        if (Build.VERSION.SDK_INT >= 30) return Environment.isExternalStorageManager();
        return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }
    void askPermission() {
        if (!onImages && Build.VERSION.SDK_INT >= 30) {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)); }
        } else {
            requestPermissions(new String[]{Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE}, 5);
        }
    }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { load(); }

    void load() {
        boolean ok = onImages ? hasImagePerm() : hasDocPerm();
        if (!ok) {
            items.clear(); adapter.notifyDataSetChanged(); list.setVisibility(View.GONE); permPanel.setVisibility(View.VISIBLE);
            msg.setText(onImages ? "To show your photos, Vaachak needs your permission. Tap the button below."
                    : "To list the documents on your phone, Vaachak needs access to files. Tap the button below, then switch on \"Allow access\" for Vaachak and come back.");
            return;
        }
        permPanel.setVisibility(View.GONE); list.setVisibility(View.VISIBLE);
        final boolean images = onImages;
        pool.execute(() -> {
            ArrayList<Item> out = query(images);
            ui.post(() -> {
                if (images != onImages) return;
                items.clear(); items.addAll(out); adapter.notifyDataSetChanged();
                if (out.isEmpty()) { list.setVisibility(View.GONE); permPanel.setVisibility(View.VISIBLE); msg.setText(images ? "No photos found." : "No documents found."); }
            });
        });
    }

    ArrayList<Item> query(boolean images) {
        ArrayList<Item> out = new ArrayList<>();
        Uri base; String sel = null; String[] args = null;
        if (images) base = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        else {
            base = MediaStore.Files.getContentUri("external");
            StringBuilder sb = new StringBuilder(); args = new String[DOC_EXT.length];
            for (int i = 0; i < DOC_EXT.length; i++) { if (i > 0) sb.append(" OR "); sb.append(MediaStore.MediaColumns.DISPLAY_NAME).append(" LIKE ?"); args[i] = "%." + DOC_EXT[i]; }
            sel = sb.toString();
        }
        String[] cols = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.DATE_ADDED, MediaStore.MediaColumns.DATE_MODIFIED};
        try (Cursor c = getContentResolver().query(base, cols, sel, args, MediaStore.MediaColumns.DATE_ADDED + " DESC")) {
            if (c == null) return out;
            while (c.moveToNext() && out.size() < 3000) {
                Item it = new Item(); it.id = c.getLong(0); it.name = c.getString(1) == null ? "File" : c.getString(1); it.size = c.getLong(2);
                long added = c.getLong(3), mod = c.getLong(4); it.date = (added > 0 ? added : mod) * 1000L;
                it.uri = ContentUris.withAppendedId(base, it.id); out.add(it);
            }
        } catch (Exception e) { /* empty list */ }
        return out;
    }

    View rowView(Item it) {
        LinearLayout r = new LinearLayout(this); r.setOrientation(LinearLayout.HORIZONTAL); r.setGravity(Gravity.CENTER_VERTICAL);
        boolean on = picked.containsKey(it.uri.toString());
        r.setBackgroundColor(on ? 0xFF3A3200 : ROW); r.setPadding(dp(10), dp(8), dp(10), dp(8)); r.setMinimumHeight(dp(68));
        TextView box = text(on ? "☑" : "☐", 30, on ? YEL : DIM, true); box.setPadding(0, 0, dp(10), 0); r.addView(box);
        if (onImages) {
            ImageView iv = new ImageView(this); iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            r.addView(iv, new LinearLayout.LayoutParams(dp(52), dp(52)));
            ((LinearLayout.LayoutParams) iv.getLayoutParams()).rightMargin = dp(10);
            Bitmap bm = thumbs.get(it.id);
            if (bm != null) iv.setImageBitmap(bm); else loadThumb(it, iv);
        }
        LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL);
        TextView n = text(it.name, 18, FG, true); n.setMaxLines(2); n.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE); col.addView(n);
        String d = DateFormat.getDateInstance(DateFormat.MEDIUM).format(new Date(it.date)) + " · " + size(it.size);
        col.addView(text(d, 14, DIM, false));
        r.addView(col, new LinearLayout.LayoutParams(0, -2, 1));
        return r;
    }
    void loadThumb(Item it, ImageView iv) {
        if (Build.VERSION.SDK_INT < 29) return;
        pool.execute(() -> {
            try {
                Bitmap bm = getContentResolver().loadThumbnail(it.uri, new Size(120, 120), null);
                thumbs.put(it.id, bm);
                ui.post(() -> iv.setImageBitmap(bm));
            } catch (Exception e) { }
        });
    }
    static String size(long b) { return b >= 1048576 ? String.format(Locale.US, "%.1f MB", b / 1048576.0) : Math.max(1, b / 1024) + " KB"; }

    void toggle(Item it) {
        String k = it.uri.toString();
        if (picked.containsKey(k)) picked.remove(k);
        else { if (!multiple) picked.clear(); picked.put(k, it); }
        adapter.notifyDataSetChanged(); updateButton();
    }
    void toggleAll() {
        boolean all = true; for (Item it : items) if (!picked.containsKey(it.uri.toString())) { all = false; break; }
        for (Item it : items) { if (all) picked.remove(it.uri.toString()); else picked.put(it.uri.toString(), it); }
        adapter.notifyDataSetChanged(); updateButton();
    }
    void updateButton() {
        int n = picked.size();
        addBtn.setEnabled(n > 0); addBtn.setAlpha(n > 0 ? 1f : 0.45f);
        addBtn.setText(n == 0 ? "Choose files to add" : "Add " + n + (n == 1 ? " file" : " files"));
    }
    void finishWithPicked() {
        if (picked.isEmpty()) return;
        Intent out = new Intent(); ClipData cd = null;
        for (Item it : picked.values()) { if (cd == null) cd = ClipData.newRawUri("files", it.uri); else cd.addItem(new ClipData.Item(it.uri)); }
        out.setClipData(cd); out.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        setResult(RESULT_OK, out); finish();
    }
    void systemPicker() {
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        startActivityForResult(Intent.createChooser(i, "Choose files"), 9);
    }
    @Override protected void onActivityResult(int req, int res, Intent d) {
        if (req == 9 && res == RESULT_OK && d != null) { setResult(RESULT_OK, d); finish(); }
    }
    @Override public void onBackPressed() { setResult(RESULT_CANCELED); finish(); }
    @Override protected void onDestroy() { pool.shutdownNow(); super.onDestroy(); }
}
