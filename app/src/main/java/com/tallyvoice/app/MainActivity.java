package com.tallyvoice.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;

public class MainActivity extends Activity {
    private WebView web;
    private android.database.sqlite.SQLiteDatabase db;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(android.graphics.Color.parseColor("#102A43"));
        db = openOrCreateDatabase("vouchers.db", MODE_PRIVATE, null);
        db.execSQL("CREATE TABLE IF NOT EXISTS vouchers(id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, data TEXT NOT NULL)");
        WebView.enableSlowWholeDocumentDraw();
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("file:///android_asset/index.html");
        setContentView(web);
        android.app.KeyguardManager k = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (k.isDeviceSecure()) {
            web.setVisibility(android.view.View.INVISIBLE);
            startActivityForResult(k.createConfirmDeviceCredentialIntent("MobiPrimo", "Unlock to continue"), 4);
        }
    }

    private void js(final String code) {
        runOnUiThread(() -> web.evaluateJavascript(code, null));
    }

    private String backupText = "";
    private byte[] fileBytes;
    private boolean keepPdf;
    private WebView pdfView;

    private void writePdf(WebView v, String name, float d) {
        android.graphics.pdf.PdfDocument doc = new android.graphics.pdf.PdfDocument();
        try (OutputStream o = new FileOutputStream(new File(getCacheDir(), "invoice.pdf"))) {
            int h = (int) Math.ceil(v.getContentHeight() * d);
            v.layout(0, 0, v.getWidth(), h);
            float scale = 595f / v.getWidth();
            int pageH = (int) (842 / scale);
            for (int top = 0, n = 1; top < h; top += pageH, n++) {
                android.graphics.pdf.PdfDocument.Page page = doc.startPage(new android.graphics.pdf.PdfDocument.PageInfo.Builder(595, 842, n).create());
                page.getCanvas().scale(scale, scale);
                page.getCanvas().translate(0, -top);
                v.draw(page.getCanvas());
                doc.finishPage(page);
            }
            doc.writeTo(o);
            if (keepPdf) { // the user picks the folder, then the finished PDF is copied there
                o.flush();
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf").putExtra(Intent.EXTRA_TITLE, name + ".pdf"), 9);
                return;
            }
            android.net.Uri uri = android.net.Uri.parse("content://com.tallyvoice.app.pdf/" + android.net.Uri.encode(name + ".pdf"));
            Intent i = new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(android.content.ClipData.newRawUri(name, uri));
            startActivity(Intent.createChooser(i, "Share invoice"));
        } catch (Exception e) {
            js("say('Could not create the PDF')");
        } finally {
            doc.close();
        }
    }

    // Speech recognition inside the app: no separate Google popup
    private SpeechRecognizer ear;
    private android.speech.tts.TextToSpeech voiceOut;
    private int wantId;
    private String wantLang;
    private long quietAt;
    private ArrayList<String> earHints = new ArrayList<>();
    private Runnable earWaiting;

    private void stopEar() {
        if (ear == null) return;
        ear.cancel();
        ear.destroy();
        ear = null;
    }

    private void startEar(final String lang, final int id) {
        stopEar();
        wantId = id;
        wantLang = lang;
        // never listen while the app is speaking, or it would hear itself
        if (System.currentTimeMillis() < quietAt || (voiceOut != null && voiceOut.isSpeaking())) {
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> { if (wantId == id) startEar(lang, id); }, 300);
            return;
        }
        earWaiting = null;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { js("onMicError(" + id + ",-1)"); return; }
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            earWaiting = () -> startEar(lang, id);
            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 7);
            return;
        }
        ear = SpeechRecognizer.createSpeechRecognizer(this);
        // words heard so far, used if the final pass gives nothing
        final String[] soFar = {""};
        ear.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle p) { js("onMicReady(" + id + ")"); }
            @Override public void onResults(Bundle results) {
                ArrayList<String> r = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String text = r == null || r.isEmpty() ? "" : r.get(0);
                js("onMicResult(" + id + "," + JSONObject.quote(text) + "," + (r == null ? "[]" : new org.json.JSONArray(r).toString()) + ")");
            }
            @Override public void onError(int error) {
                if (error == SpeechRecognizer.ERROR_NO_MATCH && !soFar[0].isEmpty()) {
                    String q = JSONObject.quote(soFar[0]);
                    js("onMicResult(" + id + "," + q + ",[" + q + "])");
                } else js("onMicError(" + id + "," + error + ")");
            }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float db) { }
            @Override public void onBufferReceived(byte[] buffer) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onPartialResults(Bundle partial) {
                ArrayList<String> p = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (p != null && !p.isEmpty() && !p.get(0).isEmpty()) soFar[0] = p.get(0);
            }
            @Override public void onEvent(int type, Bundle params) { }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        // allow a short pause between words before closing the sentence
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
        i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L);
        if (android.os.Build.VERSION.SDK_INT >= 33 && !earHints.isEmpty())
            i.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, earHints);
        ear.startListening(i);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (request != 7 || earWaiting == null) return;
        Runnable next = earWaiting;
        earWaiting = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) next.run();
        else js("onMicDenied()");
    }

    @Override
    protected void onStop() {
        stopEar();
        super.onStop();
    }

    class Bridge {
        @JavascriptInterface
        public void sharePdf(final String name, final String html) { makePdf(name, html, false); }

        @JavascriptInterface
        public void savePdf(final String name, final String html) { makePdf(name, html, true); }

        @JavascriptInterface
        public void saveBytes(String name, String base64, String mime) {
            fileBytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
            runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name), 8));
        }

        private void makePdf(final String name, final String html, final boolean keep) {
            runOnUiThread(() -> {
                keepPdf = keep;
                final float d = getResources().getDisplayMetrics().density;
                pdfView = new WebView(MainActivity.this);
                pdfView.setWebViewClient(new WebViewClient() {
                    @Override public void onPageFinished(WebView v, String url) {
                        v.postDelayed(() -> writePdf(v, name, d), 500);
                    }
                });
                pdfView.layout(0, 0, (int) (400 * d), (int) (566 * d));
                pdfView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
            });
        }

        @JavascriptInterface
        public void shareText(final String text) {
            runOnUiThread(() -> startActivity(Intent.createChooser(
                new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "Send reminder")));
        }

        @JavascriptInterface
        public void pickPhoto() {
            runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), 5));
        }

        @JavascriptInterface
        public void takePhoto() {
            runOnUiThread(() -> {
                new File(getCacheDir(), "camera.jpg").delete();
                android.net.Uri uri = android.net.Uri.parse("content://com.tallyvoice.app.pdf/camera.jpg");
                Intent i = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
                    .putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                i.setClipData(android.content.ClipData.newRawUri("photo", uri));
                try { startActivityForResult(i, 6); }
                catch (Exception e) { js("onPhoto('')"); }
            });
        }

        @JavascriptInterface
        public void autoBackup(String name, String text) {
            try {
                if (android.os.Build.VERSION.SDK_INT < 29) {
                    try (OutputStream o = new FileOutputStream(new File(getExternalFilesDir(null), name))) {
                        o.write(text.getBytes(StandardCharsets.UTF_8));
                    }
                    return;
                }
                android.net.Uri base = android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                getContentResolver().delete(base, "_display_name=?", new String[]{name});
                android.content.ContentValues v = new android.content.ContentValues();
                v.put("_display_name", name);
                v.put("mime_type", "application/json");
                try (OutputStream o = getContentResolver().openOutputStream(getContentResolver().insert(base, v))) {
                    o.write(text.getBytes(StandardCharsets.UTF_8));
                }
            } catch (Exception e) {
                js("say('Auto backup failed')");
            }
        }

        @JavascriptInterface
        public void saveFile(String name, String text) {
            backupText = text;
            runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(name.endsWith(".csv") ? "text/csv" : "application/json").putExtra(Intent.EXTRA_TITLE, name), 2));
        }

        @JavascriptInterface
        public void openFile() {
            runOnUiThread(() -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 3));
        }

        @JavascriptInterface
        public void print(final String name) {
            runOnUiThread(() -> ((android.print.PrintManager) getSystemService(PRINT_SERVICE))
                .print(name, web.createPrintDocumentAdapter(name), null));
        }

        @JavascriptInterface
        public String dbSave(String id, String status, String data) {
            android.content.ContentValues v = new android.content.ContentValues();
            v.put("status", status);
            v.put("data", data);
            if (!"0".equals(id) && db.update("vouchers", v, "id=?", new String[]{id}) > 0) return id;
            return String.valueOf(db.insertOrThrow("vouchers", null, v));
        }

        @JavascriptInterface
        public String dbAll() throws org.json.JSONException {
            org.json.JSONArray out = new org.json.JSONArray();
            try (android.database.Cursor c = db.rawQuery("SELECT id, status, data FROM vouchers ORDER BY id DESC", null)) {
                while (c.moveToNext())
                    out.put(new JSONObject().put("id", c.getString(0)).put("status", c.getString(1)).put("data", c.getString(2)));
            }
            return out.toString();
        }

        @JavascriptInterface
        public void dbDelete(String id) { db.delete("vouchers", "id=?", new String[]{id}); }

        @JavascriptInterface
        public void exit() { finish(); }

        @JavascriptInterface
        public void listen(final String lang, final int id) {
            runOnUiThread(() -> startEar(lang, id));
        }

        @JavascriptInterface
        public void keepAwake(final boolean on) {
            runOnUiThread(() -> {
                int flag = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
                if (on) getWindow().addFlags(flag); else getWindow().clearFlags(flag);
            });
        }

        @JavascriptInterface
        public void hints(final String json) {
            runOnUiThread(() -> {
                ArrayList<String> list = new ArrayList<>();
                try {
                    org.json.JSONArray a = new org.json.JSONArray(json);
                    for (int n = 0; n < a.length(); n++) list.add(a.getString(n));
                } catch (Exception ignored) { }
                earHints = list;
            });
        }

        // polite Hindi guidance; the recogniser waits until this has been spoken
        @JavascriptInterface
        public void guide(final String text) {
            runOnUiThread(() -> {
                boolean listening = ear != null && wantId != 0;
                quietAt = System.currentTimeMillis() + 600 + text.length() * 70L;
                if (listening) stopEar();
                final Runnable talk = () -> {
                    voiceOut.setLanguage(localeFor(text));
                    voiceOut.setPitch(1.2f);
                    voiceOut.setSpeechRate(0.9f);
                    voiceOut.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "guide");
                };
                if (voiceOut == null) {
                    voiceOut = new android.speech.tts.TextToSpeech(getApplicationContext(), status -> {
                        if (status == android.speech.tts.TextToSpeech.SUCCESS) talk.run();
                    });
                } else talk.run();
                if (listening) startEar(wantLang, wantId);
            });
        }

        // Hindi voice for Hindi text, Indian English for the rest
        private java.util.Locale localeFor(String text) {
            return new java.util.Locale(text.matches("(?s).*[\\u0900-\\u097F].*") ? "hi" : "en", "IN");
        }

        @JavascriptInterface
        public void speak(final String text) {
            runOnUiThread(() -> {
                boolean listening = ear != null && wantId != 0;
                quietAt = System.currentTimeMillis() + 800 + text.length() * 90L;
                if (listening) stopEar();
                if (voiceOut == null) {
                    voiceOut = new android.speech.tts.TextToSpeech(getApplicationContext(), status -> {
                        if (status == android.speech.tts.TextToSpeech.SUCCESS)
                            { voiceOut.setLanguage(localeFor(text)); voiceOut.speak(text, android.speech.tts.TextToSpeech.QUEUE_ADD, null, "line"); }
                    });
                } else { voiceOut.setLanguage(localeFor(text)); voiceOut.speak(text, android.speech.tts.TextToSpeech.QUEUE_ADD, null, "line"); }
                if (listening) startEar(wantLang, wantId);
            });
        }

        @JavascriptInterface
        public void textSize(final int percent) {
            runOnUiThread(() -> web.getSettings().setTextZoom(percent));
        }

        // this phone's Wi-Fi address, to look for Tally computers on the same network
        @JavascriptInterface
        public String lanIp() {
            String other = "";
            try {
                for (java.net.NetworkInterface n : java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces()))
                    for (java.net.InetAddress x : java.util.Collections.list(n.getInetAddresses()))
                        if (x instanceof java.net.Inet4Address && x.isSiteLocalAddress()) {
                            if (n.getName().startsWith("wlan")) return x.getHostAddress();
                            other = x.getHostAddress();
                        }
            } catch (Exception e) { }
            return other;
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> { wantId = 0; earWaiting = null; stopEar(); });
        }

        @JavascriptInterface
        public void post(final int id, final String url, final String headers, final String body) {
            new Thread(() -> {
                int status = 0;
                String text = "";
                boolean sent = false;
                HttpURLConnection c = null;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(120000);
                    c.setRequestMethod("POST");
                    c.setDoOutput(true);
                    c.setInstanceFollowRedirects(false);
                    JSONObject h = new JSONObject(headers);
                    for (Iterator<String> it = h.keys(); it.hasNext(); ) {
                        String k = it.next();
                        c.setRequestProperty(k, h.getString(k));
                    }
                    c.connect();
                    sent = true;
                    try (OutputStream o = c.getOutputStream()) {
                        o.write(body.getBytes(StandardCharsets.UTF_8));
                    }
                    status = c.getResponseCode();
                    InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream();
                    if (in != null) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                        text = out.toString("UTF-8");
                    }
                } catch (Exception e) {
                    status = 0;
                    text = e.toString();
                } finally {
                    if (c != null) c.disconnect();
                }
                js("onHttp(" + id + "," + status + "," + JSONObject.quote(text) + "," + sent + ")");
            }).start();
        }
    }

    /** Shrinks the photo, turns it upright and hands it to the page as base64 JPEG. */
    private void sendPhoto(android.net.Uri uri) {
        try {
            android.graphics.BitmapFactory.Options opt = new android.graphics.BitmapFactory.Options();
            opt.inJustDecodeBounds = true;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                android.graphics.BitmapFactory.decodeStream(in, null, opt);
            }
            opt.inSampleSize = 1;
            while (Math.max(opt.outWidth, opt.outHeight) / opt.inSampleSize > 2200) opt.inSampleSize *= 2;
            opt.inJustDecodeBounds = false;
            android.graphics.Bitmap b;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                b = android.graphics.BitmapFactory.decodeStream(in, null, opt);
            }
            int turn = 0;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                int o = new android.media.ExifInterface(in).getAttributeInt("Orientation", 1);
                turn = o == 6 ? 90 : o == 3 ? 180 : o == 8 ? 270 : 0;
            }
            if (turn != 0) {
                android.graphics.Matrix m = new android.graphics.Matrix();
                m.postRotate(turn);
                b = android.graphics.Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true);
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 80, out);
            js("onPhoto('" + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP) + "')");
        } catch (Exception e) { js("onPhoto('')"); }
    }

    @Override
    public void onBackPressed() { js("goBack()"); }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == 2 && result == RESULT_OK && data != null) {
            try (OutputStream o = getContentResolver().openOutputStream(data.getData())) {
                o.write(backupText.getBytes(StandardCharsets.UTF_8));
                js("onSaved(true)");
            } catch (Exception e) { js("onSaved(false)"); }
        }
        if ((request == 8 || request == 9) && result == RESULT_OK && data != null) {
            try (OutputStream o = getContentResolver().openOutputStream(data.getData())) {
                if (request == 8) o.write(fileBytes);
                else try (InputStream in = new java.io.FileInputStream(new File(getCacheDir(), "invoice.pdf"))) {
                    byte[] buf = new byte[8192];
                    for (int n; (n = in.read(buf)) > 0; ) o.write(buf, 0, n);
                }
                js("onSaved(true)");
            } catch (Exception e) { js("onSaved(false)"); }
        }
        if (request == 3 && result == RESULT_OK && data != null) {
            try (InputStream in = getContentResolver().openInputStream(data.getData())) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                js("onRestore(" + JSONObject.quote(out.toString("UTF-8")) + ")");
            } catch (Exception e) { js("onRestore('')"); }
        }
        if (request == 4) {
            if (result == RESULT_OK) web.setVisibility(android.view.View.VISIBLE);
            else finish();
        }
        if (request == 5 && result == RESULT_OK && data != null) sendPhoto(data.getData());
        if (request == 6 && result == RESULT_OK) sendPhoto(android.net.Uri.fromFile(new File(getCacheDir(), "camera.jpg")));
    }
}
