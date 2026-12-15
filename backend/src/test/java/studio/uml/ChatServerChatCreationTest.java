package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class ChatServerChatCreationTest {
    private static final String OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    @Test
    void signedInChatWithoutIdCreatesOwnedConversationAndDeclaresImageTool() throws Exception {
        ObjectMapper json = new ObjectMapper();
        Map<String, Document> conversations = new ConcurrentHashMap<>();
        ChatServer.ChatRepository chats = new ChatServer.ChatRepository() {
            @Override public boolean isReady() { return true; }
            @Override public AuthService.User authenticate(String token) {
                return "owner-session".equals(token)
                    ? new AuthService.User(OWNER_ID, "owner@example.test", "Owner", "", true) : null;
            }
            @Override public Document find(String ownerId, String chatId) {
                Document chat = conversations.get(chatId);
                return chat != null && ownerId.equals(chat.getString("ownerId")) ? chat : null;
            }
            @Override public void create(Document chat) { conversations.put(chat.getString("_id"), chat); }
        };
        HttpServer gemini = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        java.util.concurrent.atomic.AtomicReference<String> requestBody = new java.util.concurrent.atomic.AtomicReference<>();
        gemini.createContext("/v1beta/models/gemini-test:generateContent", exchange -> {
            requestBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] body = "{\"candidates\":[{\"content\":{\"role\":\"model\",\"parts\":[{\"text\":\"I can create that image.\"}]}}]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        gemini.start();
        MongoDatabaseService database = MongoDatabaseService.disabled();
        AuthService auth = new AuthService(database, "");
        ImageGenerationService images = new ImageGenerationService("account", "token", "100", null,
            HttpClient.newHttpClient(), ignored -> {}, new UsageQuotaService(new TestUsageQuotaStore()));
        GeminiClient client = new GeminiClient("test-key", "gemini-test", HttpClient.newHttpClient(),
            "http://127.0.0.1:" + gemini.getAddress().getPort() + "/v1beta/models/");
        WorkspaceService workspace = new WorkspaceService(Files.createTempDirectory("chat-create-test"));
        ChatServer server = new ChatServer(client, workspace, Path.of("."), "", database, auth,
            null, null, chats, images);
        server.start(0);
        try {
            URI uri = URI.create("http://127.0.0.1:" + server.boundPort() + "/api/chat");
            HttpRequest request = HttpRequest.newBuilder(uri)
                .header("Cookie", "primesupa_session=owner-session; primesupa_csrf=chat-create-csrf")
                .header("Origin", "http://127.0.0.1:" + server.boundPort())
                .header("X-CSRF-Token", "chat-create-csrf")
                .header("X-Requested-With", "XMLHttpRequest")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"message\":\"Hello Primesupa\",\"mode\":\"general\",\"history\":[]}"))
                .build();
            HttpResponse<String> response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            assertEquals(200, response.statusCode(), response.body());
            JsonNode result = json.readTree(response.body());
            String chatId = result.path("chatId").asText();
            assertTrue(chatId.matches("[a-f0-9-]{36}"));
            assertEquals(OWNER_ID, conversations.get(chatId).getString("ownerId"));
            assertEquals(ChatTitleService.summarizeFallback("Hello Primesupa"), conversations.get(chatId).getString("title"));
            JsonNode geminiRequest = json.readTree(requestBody.get());
            assertTrue(geminiRequest.toString().contains("\"generate_image\""),
                "the first Gemini request must declare generate_image after creating the chat");
            assertTrue(geminiRequest.path("systemInstruction").toString().contains("use the generate_image tool"));
            assertEquals(chatId, result.path("chatId").asText());
        } finally {
            server.stop();
            gemini.stop(0);
            database.close();
        }
    }
}
