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
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(20)).build();
    public OpenRouterClient(String key, String model) { this.key = key; this.model = model; }

    public String complete(String systemPrompt, String userText) throws Exception {
        ObjectNode body = JSON.createObjectNode();
        body.put("model", model);
        body.put("temperature", 0.2);
        ArrayNode messages = body.putArray("messages");
        messages.addObject().put("role", "system").put("content", systemPrompt);
        messages.addObject().put("role", "user").put("content", userText);
        HttpRequest request = HttpRequest.newBuilder(URI.create("https://openrouter.ai/api/v1/chat/completions"))
            .timeout(Duration.ofSeconds(90)).header("Authorization", "Bearer " + key)
            .header("Content-Type", "application/json").header("HTTP-Referer", "http://localhost:8080")
            .header("X-Title", "UML Studio").POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))).build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300)
            throw new IllegalStateException("LLM provider returned HTTP " + response.statusCode());
        JsonNode content = JSON.readTree(response.body()).path("choices").path(0).path("message").path("content");
        if (content.isMissingNode() || content.isNull()) throw new IllegalStateException("Empty LLM response");
        return content.asText();
    }
}