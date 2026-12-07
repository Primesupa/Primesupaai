package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.bson.Document;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.util.logging.Logger;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import javax.imageio.ImageIO;

/** Cloudflare Workers AI image generation with owner-scoped persistence and bounded quotas. */
public final class ImageGenerationService {
    static final int MAX_PROMPT = 600;
    static final int MAX_IMAGE_BYTES = 2 * 1024 * 1024;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Logger LOGGER = Logger.getLogger(ImageGenerationService.class.getName());
    private static final java.util.Map<String, java.util.ArrayDeque<Long>> USER_HOURLY = new java.util.HashMap<>();
    private static final ConcurrentHashMap<String, Window> USER_DAILY = new ConcurrentHashMap<>();
    private static Window GLOBAL_DAILY = new Window(0, 0);
    private final String accountId;
    private final String token;
    private final int dailyCap;
    private final MongoDatabaseService database;
    private final HttpClient http;
    private final ImageStore imageStore;

    @FunctionalInterface interface ImageStore { void store(Document image); }

    private record Window(long start, int count) {}

    public ImageGenerationService(String accountId, String token, String cap, MongoDatabaseService database) {
        this(accountId, token, cap, database, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build(),
            database == null ? null : database::storeImage);
    }

    ImageGenerationService(String accountId, String token, String cap, MongoDatabaseService database, HttpClient http) {
        this(accountId, token, cap, database, http, database == null ? null : database::storeImage);
    }

    ImageGenerationService(String accountId, String token, String cap, MongoDatabaseService database,
                           HttpClient http, ImageStore imageStore) {
        this.accountId = accountId == null ? "" : accountId.strip();
        this.token = token == null ? "" : token.strip();
        int parsed = 100;
        try { if (cap != null && !cap.isBlank()) parsed = Integer.parseInt(cap.strip()); } catch (NumberFormatException ignored) {}
        this.dailyCap = Math.max(1, Math.min(100_000, parsed));
        this.database = database;
        this.http = http;
        this.imageStore = imageStore;
    }

    public boolean isEnabled() { return !accountId.isBlank() && !token.isBlank() && imageStore != null
        && (database == null || database.isConfigured()); }

    public ObjectNodeResult generate(String ownerId, String chatId, String prompt) throws Exception {
        return generate(ownerId, chatId, prompt, null);
    }

    public ObjectNodeResult generate(String ownerId, String chatId, String prompt, String originalRequest) throws Exception {
        String clean = validatePrompt(prompt);
        if (!isEnabled()) throw new IllegalStateException("Image creation is not configured yet.");
        if (ownerId == null || ownerId.isBlank() || chatId == null || chatId.isBlank())
            throw new IllegalArgumentException("Image creation is available inside a signed-in chat.");
        if (isBlocked(clean) || (originalRequest != null && isBlocked(originalRequest))) throw new IllegalArgumentException("I can’t create that image request, but I can help with a safer alternative.");
        long reservationTime = System.currentTimeMillis();
        reserve(ownerId, reservationTime);
        boolean succeeded = false;
        try {
            JsonNode requestBody = JSON.createObjectNode().put("prompt", clean).put("steps", 4);
            HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.cloudflare.com/client/v4/accounts/"
                + accountId + "/ai/run/@cf/black-forest-labs/flux-1-schnell"))
                .timeout(Duration.ofSeconds(40)).header("Authorization", "Bearer " + token)
                .header("Content-Type", "application/json").header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(requestBody))).build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                logProviderFailure(response.statusCode(), response.body());
                throw new IllegalStateException(userMessageForStatus(response.statusCode()));
            }
            JsonNode root = JSON.readTree(response.body());
            String encoded = root.path("result").path("image").asText("");
            if (encoded.isBlank()) throw new IllegalStateException("The image provider returned an empty image. Please retry.");
            byte[] bytes;
            try { bytes = Base64.getDecoder().decode(encoded); }
            catch (IllegalArgumentException invalid) { throw new IllegalStateException("The image provider returned an invalid image."); }
            String mime = "image/png";
            if (bytes.length > MAX_IMAGE_BYTES) {
                BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(bytes));
                if (decoded == null) throw new IllegalStateException("The generated image was too large to store safely.");
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                if (!ImageIO.write(decoded, "jpeg", output) || output.size() > MAX_IMAGE_BYTES)
                    throw new IllegalStateException("The generated image was too large to store safely.");
                bytes = output.toByteArray();
                mime = "image/jpeg";
            }
            String id = UUID.randomUUID().toString();
            imageStore.store(new Document("_id", id).append("ownerId", ownerId).append("conversationId", chatId)
                .append("prompt", clean).append("contentType", mime).append("data", bytes).append("createdAt", new java.util.Date()));
            succeeded = true;
            return new ObjectNodeResult(id, clean, mime);
        } catch (HttpTimeoutException timeout) {
            throw new IllegalStateException("Image generation is temporarily unavailable. Please retry shortly.");
        } finally {
            if (!succeeded) release(ownerId, reservationTime);
        }
    }

    static String validatePrompt(String prompt) {
        String value = prompt == null ? "" : prompt.strip();
        if (value.isBlank() || value.length() > MAX_PROMPT)
            throw new IllegalArgumentException("Please provide an image prompt of 1 to 600 characters.");
        return value;
    }

    static boolean isBlocked(String prompt) {
        String p = prompt.toLowerCase(java.util.Locale.ROOT);
        return java.util.regex.Pattern.compile("\\b(child|minor|underage|teen|teenager|schoolgirl|schoolboy)\\b.{0,60}\\b(nude|naked|sexual|sex|erotic|porn)\\b|\\b(nude|naked|sexual|sex|erotic|porn)\\b.{0,60}\\b(child|minor|underage|teen|teenager|schoolgirl|schoolboy)\\b", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(p).find()
            || p.matches("(?s).*\\b(deepfake|face swap|make .* look like|impersonate)\\b.*\\b(real person|celebrity|politician|private person|my ex|my teacher|my friend|my coworker|my colleague|my classmate|my neighbor|family member|someone I know)\\b.*")
            || p.matches("(?s).*\\b(sexual|nude|naked|porn|erotic)\\b.*\\b(real person|celebrity|politician|private person|my ex|my teacher|my friend|my coworker|my colleague|my classmate|my neighbor|family member|someone I know)\\b.*")
            || java.util.regex.Pattern.compile("\\b(gore|dismemberment|eviscerat|decapitat|graphic torture|entrails)\\b").matcher(p).find()
            || java.util.regex.Pattern.compile("\\b(build|make|create|design|depict|illustrate|show)\\b.{0,80}\\b(bomb|explosive|weapon for attack|poison|illegal drug|counterfeit currency|fake id|human trafficking|child abuse|terrorist propaganda)\\b").matcher(p).find()
            || java.util.regex.Pattern.compile("\\b(illegal|fraud|scam|identity theft|counterfeit|stolen goods|human trafficking|terrorist activity)\\b").matcher(p).find();
    }

    void reserve(String ownerId, long now) {
        long hour = Math.floorDiv(now, 3_600_000L) * 3_600_000L;
        long day = Instant.ofEpochMilli(now).atZone(ZoneOffset.UTC).truncatedTo(ChronoUnit.DAYS).toInstant().toEpochMilli();
        synchronized (ImageGenerationService.class) {
            java.util.ArrayDeque<Long> hourly = USER_HOURLY.computeIfAbsent(ownerId, ignored -> new java.util.ArrayDeque<>());
            while (!hourly.isEmpty() && hourly.peekFirst() <= now - 3_600_000L) hourly.removeFirst();
            if (hourly.size() >= 5) throw new IllegalStateException("You’ve reached your image limit for this hour. It resets in "
                + resetIn(hourly.peekFirst() + 3_600_000L - now) + ".");
            Window d = USER_DAILY.getOrDefault(ownerId, new Window(day, 0));
            if (d.start != day) d = new Window(day, 0);
            if (d.count >= 15) throw new IllegalStateException("You’ve reached your image limit for today. It resets at 00:00 UTC.");
            if (GLOBAL_DAILY.start != day) GLOBAL_DAILY = new Window(day, 0);
            if (GLOBAL_DAILY.count >= dailyCap) throw new IllegalStateException("Image creation is at its daily capacity. It resets at 00:00 UTC.");
            hourly.addLast(now);
            USER_DAILY.put(ownerId, new Window(day, d.count + 1));
            GLOBAL_DAILY = new Window(day, GLOBAL_DAILY.count + 1);
        }
    }

    public int imagesUsedToday(String ownerId, long nowMillis) {
        if (ownerId == null || ownerId.isBlank()) return 0;
        long day = Instant.ofEpochMilli(nowMillis).atZone(ZoneOffset.UTC).truncatedTo(ChronoUnit.DAYS).toInstant().toEpochMilli();
        synchronized (ImageGenerationService.class) {
            Window usage = USER_DAILY.get(ownerId);
            return usage != null && usage.start == day ? usage.count : 0;
        }
    }

    static String userMessageForStatus(int status) {
        return switch (status) {
            case 401, 403 -> "Image provider credentials are not authorised.";
            case 404 -> "Image provider account or model was not found.";
            case 429 -> "The image provider is busy or its free allowance is used up. Try again later.";
            default -> "Image generation is temporarily unavailable. Please retry shortly.";
        };
    }

    private void logProviderFailure(int status, String body) {
        String raw = body == null ? "" : body;
        String truncated = raw.length() > 500 ? raw.substring(0, 500) : raw;
        truncated = truncated.replace(token, "[REDACTED]")
            .replaceAll("(?i)(bearer\\s+)[^\\s\\\",}]+", "$1[REDACTED]");
        String errors = "[]";
        try {
            JsonNode parsed = JSON.readTree(raw);
            JsonNode array = parsed.path("errors");
            if (array.isArray()) {
                var safeErrors = JSON.createArrayNode();
                for (JsonNode error : array) {
                    var item = JSON.createObjectNode();
                    if (error.has("code")) item.put("code", error.path("code").asText());
                    if (error.has("message")) {
                        String message = error.path("message").asText().replace(token, "[REDACTED]")
                            .replaceAll("(?i)bearer\\s+[^\\s]+", "Bearer [REDACTED]");
                        item.put("message", message.length() > 300 ? message.substring(0, 300) : message);
                    }
                    safeErrors.add(item);
                }
                errors = JSON.writeValueAsString(safeErrors);
            }
        } catch (Exception ignored) { errors = "[]"; }
        LOGGER.warning("Cloudflare image provider failure: status=" + status + ", errors=" + errors
            + ", body(first 500 chars)=" + truncated);
    }

    private static void release(String ownerId, long reservedAt) {
        long day = Instant.ofEpochMilli(reservedAt).atZone(ZoneOffset.UTC).truncatedTo(ChronoUnit.DAYS).toInstant().toEpochMilli();
        synchronized (ImageGenerationService.class) {
            java.util.ArrayDeque<Long> hourly = USER_HOURLY.get(ownerId);
            if (hourly != null) {
                hourly.removeLastOccurrence(reservedAt);
                if (hourly.isEmpty()) USER_HOURLY.remove(ownerId);
            }
            Window userDay = USER_DAILY.get(ownerId);
            if (userDay != null && userDay.start == day) {
                if (userDay.count <= 1) USER_DAILY.remove(ownerId);
                else USER_DAILY.put(ownerId, new Window(day, userDay.count - 1));
            }
            if (GLOBAL_DAILY.start == day && GLOBAL_DAILY.count > 0)
                GLOBAL_DAILY = new Window(day, GLOBAL_DAILY.count - 1);
        }
    }

    static void resetLimitsForTests() { synchronized (ImageGenerationService.class) { USER_HOURLY.clear(); USER_DAILY.clear(); GLOBAL_DAILY = new Window(0, 0); } }

    private static String resetIn(long millis) {
        long minutes = Math.max(1, (millis + 59_999L) / 60_000L);
        return minutes + (minutes == 1 ? " minute" : " minutes");
    }

    public record ObjectNodeResult(String id, String prompt, String contentType) {}
}
