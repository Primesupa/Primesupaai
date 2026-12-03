package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;

public final class GeminiClient {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final String key, model;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    public GeminiClient(String key, String model) {
        this.key = key == null ? "" : key.strip();
        this.model = model == null || model.isBlank() ? "gemini-3.5-flash-lite" : model.strip();
    }

    public String complete(String systemPrompt, JsonNode history, String userText, String imageData) throws Exception {
        if (key.isBlank()) throw new IllegalStateException("GEMINI_NOT_CONFIGURED: Add GEMINI_API_KEY in Render environment variables. Create a free key at https://aistudio.google.com/apikey.");
        ObjectNode body = JSON.createObjectNode();
        body.putObject("systemInstruction").putArray("parts").addObject().put("text", systemPrompt);
        body.putObject("generationConfig").put("temperature", 0.2).put("maxOutputTokens", 2800);
        ArrayNode contents = body.putArray("contents");
        if (history != null && history.isArray()) {
            int start = Math.max(0, history.size() - 6);
            int chars = 0;
            String previousRole = "";
            for (int i = start; i < history.size(); i++) {
                JsonNode item = history.get(i);
                String role = item.path("role").asText("");
                String text = item.path("content").asText("");
                if (!("user".equals(role) || "assistant".equals(role)) || text.isBlank()
                    || text.length() > 1400 || chars + text.length() > 5000) continue;
                // Gemini requires a user turn first and alternating user/model turns.
                if (contents.isEmpty() && !"user".equals(role)) continue;
                if (role.equals(previousRole)) continue;
                ObjectNode turn = contents.addObject().put("role", "assistant".equals(role) ? "model" : "user");
                turn.putArray("parts").addObject().put("text", text);
                previousRole = role;
                chars += text.length();
            }
            // The new prompt below is a user turn; discard an incomplete trailing user turn.
            if (!contents.isEmpty() && "user".equals(previousRole)) {
                contents.remove(contents.size() - 1);
            }
        }
        ObjectNode current = contents.addObject().put("role", "user");
        ArrayNode parts = current.putArray("parts");
        parts.addObject().put("text", userText);
        if (imageData != null && !imageData.isBlank()) {
            int comma = imageData.indexOf(',');
            if (comma < 0) throw new IllegalArgumentException("Invalid image attachment.");
            String mime = imageData.substring(5, imageData.indexOf(';'));
            parts.addObject().putObject("inlineData").put("mimeType", mime)
                .put("data", imageData.substring(comma + 1));
        }

        HttpRequest request = HttpRequest.newBuilder(URI.create(
            "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent"))
            .timeout(Duration.ofSeconds(55))
            .header("x-goog-api-key", key)
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))).build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) throw providerError(response.statusCode(), response.body());
        JsonNode root = JSON.readTree(response.body());
        StringBuilder answer = new StringBuilder();
        for (JsonNode part : root.path("candidates").path(0).path("content").path("parts")) {
            if (part.hasNonNull("text")) answer.append(part.path("text").asText());
        }
        if (answer.isEmpty()) throw new IllegalStateException("GEMINI_EMPTY_RESPONSE: Gemini returned no text. The response may have been blocked or the free quota may be exhausted.");
        return answer.toString();
    }

    private static IllegalStateException providerError(int status, String body) {
        String detail = switch (status) {
            case 400 -> "GEMINI_400: Gemini rejected the request. Check the model and request format.";
            case 401, 403 -> "GEMINI_AUTH: Gemini rejected the API key. Check GEMINI_API_KEY in Render.";
            case 404 -> "GEMINI_404: The configured Gemini model is unavailable. Use gemini-3.5-flash-lite.";
            case 429 -> "GEMINI_FREE_LIMIT: Gemini's free-tier rate or daily quota has been reached. Please wait and try again later. No paid provider will be used.";
            default -> status >= 500 ? "GEMINI_" + status + ": Gemini is temporarily unavailable. Try again shortly."
                : "GEMINI_" + status + ": Gemini rejected this request.";
        };
        System.err.println(detail + " Provider response: " + (body == null ? "" : body.replaceAll("[\\r\\n\\t]+", " ").substring(0, Math.min(body.replaceAll("[\\r\\n\\t]+", " ").length(), 500))));
        return new IllegalStateException(detail);
    }
}
