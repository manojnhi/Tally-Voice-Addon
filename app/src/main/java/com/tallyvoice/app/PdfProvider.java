package com.tallyvoice.app;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;

public class PdfProvider extends ContentProvider {
    private File file() { return new File(getContext().getCacheDir(), "invoice.pdf"); }
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if ("camera.jpg".equals(u.getLastPathSegment()))
            return ParcelFileDescriptor.open(new File(getContext().getCacheDir(), "camera.jpg"), ParcelFileDescriptor.parseMode(mode));
        return ParcelFileDescriptor.open(file(), ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[]{"_display_name", "_size"});
        c.addRow(new Object[]{u.getLastPathSegment(), file().length()});
        return c;
    }
    @Override public String getType(Uri u) { return "camera.jpg".equals(u.getLastPathSegment()) ? "image/jpeg" : "application/pdf"; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
