// Legacy OpenRouter client retained for source compatibility; runtime uses GeminiClient.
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

public final class OpenRouterClient {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final String key, model;
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(8))
        .followRedirects(HttpClient.Redirect.NORMAL)
        .build();

    public OpenRouterClient(String key, String model) {
        if (key == null || key.isBlank()) throw new IllegalArgumentException("OPENROUTER_API_KEY is missing.");
        this.key = key.strip();
        this.model = model == null || model.isBlank() ? "openrouter/free" : model.strip();
    }

    public String complete(String systemPrompt, String userText) throws Exception {
        return complete(systemPrompt, null, userText);
    }

    public String complete(String systemPrompt, JsonNode history, String userText) throws Exception {
        return complete(systemPrompt, history, userText, null);
    }

    public String complete(String systemPrompt, JsonNode history, String userText, String imageData) throws Exception {
        ObjectNode body = JSON.createObjectNode();
        body.put("model", model);
        body.put("temperature", 0.2);
        boolean diagramRequest = userText != null && userText.matches("(?is).*\\b(class diagram|use[- ]case diagram|sequence diagram|activity diagram|state diagram|component diagram|deployment diagram|plantuml|uml diagram|draw .*diagram|create .*diagram)\\b.*");
        body.put("max_tokens", diagramRequest ? 2600 : 2800);
        ArrayNode messages = body.putArray("messages");
        messages.addObject().put("role", "system").put("content", systemPrompt);

        if (history != null && history.isArray()) {
            int start = Math.max(0, history.size() - (diagramRequest ? 4 : 6));
            int historyChars = 0;
            for (int i = start; i < history.size(); i++) {
                JsonNode item = history.get(i);
                String role = item.path("role").asText("");
                String content = item.path("content").asText("");
                if (("user".equals(role) || "assistant".equals(role))
                    && !content.isBlank() && content.length() <= 1400 && historyChars + content.length() <= (diagramRequest ? 3000 : 5000)) {
                    messages.addObject().put("role", role).put("content", content);
                    historyChars += content.length();
                }
            }
        }
        ObjectNode userMessage = messages.addObject().put("role", "user");
        if (imageData == null || imageData.isBlank()) {
            userMessage.put("content", userText);
        } else {
            ArrayNode parts = userMessage.putArray("content");
            parts.addObject().put("type", "text").put("text", userText);
            ObjectNode imagePart = parts.addObject().put("type", "image_url").putObject("image_url");
            imagePart.put("url", imageData).put("detail", "auto");
        }

        HttpRequest request = HttpRequest.newBuilder(URI.create("https://openrouter.ai/api/v1/chat/completions"))
            .timeout(Duration.ofSeconds(42))
            .header("Authorization", "Bearer " + key)
            .header("Content-Type", "application/json")
            .header("HTTP-Referer", "https://uml-studio-6lko.onrender.com")
            .header("X-Title", "Primesupa")
            .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body)))
            .build();

        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw providerError(response.statusCode(), response.body());
        }

        JsonNode root = JSON.readTree(response.body());
        JsonNode content = root.path("choices").path(0).path("message").path("content");
        if (content.isMissingNode() || content.isNull() || content.asText().isBlank()) {
            String reason = root.path("error").path("message").asText("The provider returned an empty answer.");
            throw new IllegalStateException("OPENROUTER_EMPTY_RESPONSE: " + safeMessage(reason));
        }
        return content.asText();
    }

    private static IllegalStateException providerError(int status, String body) {
        String providerMessage = "No additional details were provided.";
        try {
            JsonNode error = JSON.readTree(body).path("error");
            providerMessage = error.path("message").asText(providerMessage);
        } catch (Exception ignored) {
            // Provider error bodies are not guaranteed to be JSON.
        }
        String safe = safeMessage(providerMessage);
        String detail = switch (status) {
            case 401 -> "OPENROUTER_401: OpenRouter rejected the API key. Replace OPENROUTER_API_KEY in Render with a new, enabled key.";
            case 402 -> "OPENROUTER_402: OpenRouter rejected the request because the account or key has a credit or spending-limit issue. Check OpenRouter credits and key limits.";
            case 403 -> "OPENROUTER_403: OpenRouter denied this request. Check key permissions and account access.";
            case 404 -> "OPENROUTER_404: The selected model is unavailable. Use OPENROUTER_MODEL=openrouter/free.";
            case 429 -> "OPENROUTER_429: The free model is rate-limited. Wait briefly and try again.";
            default -> status >= 500
                ? "OPENROUTER_" + status + ": The model provider is temporarily unavailable. Try again shortly."
                : "OPENROUTER_" + status + ": The model provider rejected the request.";
        };
        System.err.println(detail + " Provider detail: " + safe);
        return new IllegalStateException(detail);
    }

    private static String safeMessage(String value) {
        if (value == null || value.isBlank()) return "No additional details were provided.";
        String cleaned = value.replaceAll("[\\r\\n\\t]+", " ")
            .replaceAll("(?i)sk-or-v1-[a-z0-9]+", "[redacted]");
        return cleaned.substring(0, Math.min(cleaned.length(), 300));
    }
}
