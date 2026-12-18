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
import java.util.function.Supplier;

/** Bounded, privacy-preserving abstract shape sketch generation and validation. */
final class ShapeSketchService {
    static final int MAX_PROMPT_CHARS = 500;
    static final int MAX_PRIMITIVES = 18;
    static final long CACHE_TTL_MILLIS = 10 * 60 * 1000L;
    static final int CACHE_CAPACITY = 500;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final java.util.Set<String> TYPES = java.util.Set.of(
        "box", "sphere", "cylinder", "cone", "pyramid", "torus", "capsule", "plane");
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
        if (prompt == null || generator == null || Boolean.TRUE.equals(degraded.get())) return null;
        long now = clock.getAsLong();
        String key;
        try { key = sha256(prompt); } catch (Exception unavailable) { return null; }
        Entry hit = cache.get(key);
        if (hit != null) {
            if (hit.expiresAt() > now) return hit.sketch().deepCopy();
            cache.remove(key);
        }
        try {
            String output = generator.generate(prompt);
            ObjectNode validated = validateSpec(output);
            if (validated == null) return null;
            cache.put(key, new Entry(validated.deepCopy(), now + CACHE_TTL_MILLIS));
            while (cache.size() > CACHE_CAPACITY) cache.remove(cache.keySet().iterator().next());
            return validated;
        } catch (Exception ignored) {
            return null;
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
            JsonNode root = JSON.readTree(output);
            if (root == null || !root.isObject() || !root.path("primitives").isArray()) return null;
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
                String color = primitive.path("color").asText("");
                if (pos == null || size == null || rot == null || !COLOR.matcher(color).matches()) return null;
                ObjectNode safe = primitives.addObject().put("type", type).put("color", color);
                putVector(safe.putArray("pos"), pos);
                putVector(safe.putArray("size"), size);
                putVector(safe.putArray("rot"), rot);
            }
            return result;
        } catch (Exception invalid) { return null; }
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
