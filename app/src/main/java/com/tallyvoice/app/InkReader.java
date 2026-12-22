package com.tallyvoice.app;

import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.vision.digitalink.recognition.*;
import org.json.JSONArray;
import java.util.function.BiConsumer;

/** Reads finger or pen writing. The English model (about 20 MB) downloads once, then works offline. */
final class InkReader {
    private static DigitalInkRecognizer recognizer;

    /** json: [[[x,y,timeMs],...],...]  done: (text, error) */
    static void read(String json, BiConsumer<String, String> done) {
        try {
            Ink.Builder ink = Ink.builder();
            JSONArray strokes = new JSONArray(json);
            for (int i = 0; i < strokes.length(); i++) {
                JSONArray points = strokes.getJSONArray(i);
                Ink.Stroke.Builder stroke = Ink.Stroke.builder();
                for (int j = 0; j < points.length(); j++) {
                    JSONArray p = points.getJSONArray(j);
                    stroke.addPoint(Ink.Point.create((float) p.getDouble(0), (float) p.getDouble(1), p.getLong(2)));
                }
                ink.addStroke(stroke.build());
            }
            Ink written = ink.build();
            DigitalInkRecognitionModel model = DigitalInkRecognitionModel.builder(
                    DigitalInkRecognitionModelIdentifier.fromLanguageTag("en-US")).build();
            RemoteModelManager.getInstance().download(model, new DownloadConditions.Builder().build())
                .addOnSuccessListener(ok -> {
                    if (recognizer == null) recognizer = DigitalInkRecognition.getClient(DigitalInkRecognizerOptions.builder(model).build());
                    recognizer.recognize(written)
                        .addOnSuccessListener(r -> done.accept(r.getCandidates().isEmpty() ? "" : r.getCandidates().get(0).getText(), ""))
                        .addOnFailureListener(e -> done.accept("", "Could not read the writing"));
                })
                .addOnFailureListener(e -> done.accept("", "Handwriting data not downloaded. Connect to the internet once"));
        } catch (Exception e) {
            done.accept("", "Could not read the writing");
        }
    }
}
