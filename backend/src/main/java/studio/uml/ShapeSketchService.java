package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.net.http.HttpTimeoutException;
import java.util.function.Supplier;

/** Bounded, privacy-preserving abstract shape sketch generation and validation. */
final class ShapeSketchService {
    static final int MAX_PROMPT_CHARS = 500;
    static final int MAX_PRIMITIVES = 36;
    static final long CACHE_TTL_MILLIS = 10 * 60 * 1000L;
    static final int CACHE_CAPACITY = 500;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final java.util.Set<String> TYPES = java.util.Set.of(
        "box", "sphere", "cylinder", "cone", "pyramid", "torus", "capsule", "plane", "mesh");
    private static final java.util.regex.Pattern COLOR = java.util.regex.Pattern.compile("^#[0-9a-fA-F]{6}$");
    private static final java.util.regex.Pattern SCRIPT = java.util.regex.Pattern.compile(
        "(?is)<(script|style)[^>]*>.*?</\\1\\s*>");
    private static final java.util.regex.Pattern TAG = java.util.regex.Pattern.compile("(?s)<[^>]*>");
    private static final java.util.regex.Pattern CONTROL = java.util.regex.Pattern.compile("[\\p{Cntrl}&&[^\\n\\t]]");

    @FunctionalInterface interface Generator { String generate(String prompt) throws Exception; }
    private record Entry(ObjectNode sketch, long expiresAt) { }
    private final Generator generator;
    private final Supplier<Boolean> degraded;
    private final java.util.function.LongSupplier clock;
    private final LinkedHashMap<String, Entry> cache = new LinkedHashMap<>(64, .75f, true);

    ShapeSketchService(Generator generator, Supplier<Boolean> degraded) {
        this(generator, degraded, System::currentTimeMillis);
    }
    ShapeSketchService(Generator generator, Supplier<Boolean> degraded, java.util.function.LongSupplier clock) {
        this.generator = generator;
        this.degraded = degraded == null ? () -> false : degraded;
        this.clock = clock == null ? System::currentTimeMillis : clock;
    }

    synchronized ObjectNode sketch(String rawPrompt) {
        String prompt = normalizePrompt(rawPrompt);
        if (prompt == null || generator == null) return null;
        if (Boolean.TRUE.equals(degraded.get())) { System.out.println("SKETCH_COOLDOWN"); return null; }
        long now = clock.getAsLong();
        String key;
        try { key = sha256(prompt); } catch (Exception unavailable) { return null; }
        Entry hit = cache.get(key);
        if (hit != null) {
            if (hit.expiresAt() > now) { System.out.println("SKETCH_OK"); return hit.sketch().deepCopy(); }
            cache.remove(key);
        }
        try {
            String output = generator.generate(prompt);
            if (output == null) return null;
            if (output.isBlank()) { System.out.println("SKETCH_PARSE"); return null; }
            JsonNode parsed = parseFirstObject(output);
            if (parsed == null) { System.out.println("SKETCH_PARSE"); return null; }
            ObjectNode validated = validateSpec(parsed);
            if (validated == null) { System.out.println("SKETCH_INVALID"); return null; }
            System.out.println("SKETCH_OK");
            cache.put(key, new Entry(validated.deepCopy(), now + CACHE_TTL_MILLIS));
            while (cache.size() > CACHE_CAPACITY) cache.remove(cache.keySet().iterator().next());
            return validated;
        } catch (HttpTimeoutException | java.util.concurrent.TimeoutException timeout) {
            System.out.println("SKETCH_TIMEOUT"); return null;
        } catch (Exception ignored) {
            System.out.println("SKETCH_INVALID"); return null;
        }
    }

    static String normalizePrompt(String value) {
        if (value == null) return null;
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFC).strip().replaceAll("\\s+", " ");
        if (normalized.isEmpty() || normalized.length() > MAX_PROMPT_CHARS) return null;
        return normalized;
    }

    static ObjectNode validateSpec(String output) {
        if (output == null || output.isBlank()) return null;
        try {
            return validateSpec(parseFirstObject(output));
        } catch (Exception invalid) { return null; }
    }

    private static ObjectNode validateSpec(JsonNode root) {
        try {
            if (root == null || !root.isObject() || !root.path("label").isTextual() || !root.path("primitives").isArray()) return null;
            JsonNode input = root.path("primitives");
            if (input.size() > MAX_PRIMITIVES) return null;
            String label = plainLabel(root.path("label").asText(""));
            ObjectNode result = JSON.createObjectNode().put("label", label);
            ArrayNode primitives = result.putArray("primitives");
            for (JsonNode primitive : input) {
                if (!primitive.isObject()) return null;
                String type = primitive.path("type").asText("");
                if (!TYPES.contains(type)) return null;
                double[] pos = vector(primitive.path("pos"), -1.2, 1.2);
                double[] size = vector(primitive.path("size"), 0.02, 2.0);
                double[] rot = vector(primitive.path("rot"), -6.3, 6.3);
                if (!primitive.path("color").isTextual()) return null;
                String color = primitive.path("color").asText("");
                if (pos == null || size == null || rot == null || !COLOR.matcher(color).matches()) return null;
                ObjectNode safe = primitives.addObject().put("type", type).put("color", color);
                putVector(safe.putArray("pos"), pos);
                putVector(safe.putArray("size"), size);
                putVector(safe.putArray("rot"), rot);
                if ("mesh".equals(type)) {
                    if (!validMesh(primitive)) return null;
                    safe.set("vertices", primitive.path("vertices").deepCopy());
                    safe.set("triangles", primitive.path("triangles").deepCopy());
                }
            }
            return result;
        } catch (Exception invalid) { return null; }
    }

    private static JsonNode parseFirstObject(String output) {
        if (output == null || output.isBlank()) return null;
        String text = output.strip();
        text = text.replaceFirst("^\\s*```(?:json)?\\s*", "").replaceFirst("\\s*```\\s*$", "").strip();
        int start = text.indexOf(123); if (start < 0) return null;
        boolean quoted = false, escaped = false; int depth = 0;
        for (int i = start; i < text.length(); i++) {
            char c = text.charAt(i);
            if (quoted) {
                if (escaped) escaped = false;
                else if (c == 92) escaped = true;
                else if (c == 34) quoted = false;
                continue;
            }
            if (c == 34) quoted = true;
            else if (c == 123) depth++;
            else if (c == 125 && --depth == 0) {
                try { return JSON.readTree(text.substring(start, i + 1)); } catch (Exception invalid) { return null; }
            }
        }
        return null;
    }
    private static boolean validMesh(JsonNode primitive) {
        JsonNode vertices = primitive.path("vertices"), triangles = primitive.path("triangles");
        if (!vertices.isArray() || vertices.size() < 4 || vertices.size() > 64 || !triangles.isArray() || triangles.size() < 4 || triangles.size() > 96) return false;
        for (JsonNode vertex : vertices) { if (!vertex.isArray() || vertex.size() != 3) return false; for (JsonNode n : vertex) if (!n.isNumber() || !Double.isFinite(n.doubleValue()) || n.doubleValue() < -0.5 || n.doubleValue() > 0.5) return false; }
        for (JsonNode t : triangles) { if (!t.isArray() || t.size() != 3) return false; int a=t.path(0).asInt(-1),b=t.path(1).asInt(-1),c=t.path(2).asInt(-1); if (!t.path(0).isIntegralNumber()||!t.path(1).isIntegralNumber()||!t.path(2).isIntegralNumber()||a<0||b<0||c<0||a>=vertices.size()||b>=vertices.size()||c>=vertices.size()||a==b||b==c||a==c)return false; }
        return true;
    }

    private static String plainLabel(String raw) {
        String clean = SCRIPT.matcher(raw == null ? "" : raw).replaceAll("");
        clean = TAG.matcher(clean).replaceAll("");
        clean = CONTROL.matcher(clean).replaceAll("");
        clean = clean.replace('&', ' ').replaceAll("\\s+", " ").strip();
        return clean.substring(0, Math.min(40, clean.length()));
    }

    private static double[] vector(JsonNode value, double min, double max) {
        if (!value.isArray() || value.size() != 3) return null;
        double[] out = new double[3];
        for (int i = 0; i < 3; i++) {
            JsonNode item = value.get(i);
            if (item == null || !item.isNumber()) return null;
            double number = item.doubleValue();
            if (!Double.isFinite(number)) return null;
            out[i] = Math.max(min, Math.min(max, number));
        }
        return out;
    }

    private static void putVector(ArrayNode target, double[] values) {
        for (double value : values) target.add(value);
    }

    private static String sha256(String value) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        return java.util.HexFormat.of().formatHex(digest);
    }
}
