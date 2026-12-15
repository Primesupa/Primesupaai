package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class ChatServerDataExportTest {
    private static final String CSRF = "export-csrf-token";
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void exportIsOwnerScopedAndNeverIncludesSecretsOrInternalIdentifiers() throws Exception {
        FakeExportRepository repository = new FakeExportRepository();
        ObjectNodeAssert ownerA = new ObjectNodeAssert(ChatServer.buildUserDataExport(repository, "user-a"));
        ObjectNodeAssert ownerB = new ObjectNodeAssert(ChatServer.buildUserDataExport(repository, "user-b"));

        assertTrue(ownerA.json.contains("alice@example.test"));
        assertTrue(ownerA.json.contains("Alice private chat"));
        assertTrue(ownerA.json.contains("Alice memory"));
        assertTrue(ownerA.json.contains("Alice feedback"));
        assertTrue(ownerA.json.contains("alice-image.webp"));
        assertTrue(ownerA.json.contains("alice-report.pdf"));
        assertTrue(ownerA.json.contains("PS-ALICE1"));
        assertTrue(ownerA.json.contains("Alice support message"));
        assertFalse(ownerA.json.contains("bob@example.test"));
        assertFalse(ownerA.json.contains("user-a"));
        assertFalse(ownerA.json.contains("alice-session-token"));
        assertFalse(ownerA.json.contains("passwordHash"));
        assertFalse(ownerA.json.contains("passwordSalt"));
        assertFalse(ownerA.json.contains("googleSub"));
        assertFalse(ownerA.json.contains("tokenHash"));
        assertTrue(ownerB.json.contains("bob@example.test"));
        assertFalse(ownerB.json.contains("alice@example.test"));
        assertFalse(ownerB.json.contains("Alice private chat"));
    }

    @Test
    void exportEndpointRequiresSameOriginCsrfAndEnforcesThreePerDay() throws Exception {
        FakeExportRepository repository = new FakeExportRepository();
        MongoDatabaseService database = MongoDatabaseService.disabled();
        ChatServer server = new ChatServer(null, null, Path.of("."), "", database,
            null, null, null, null, null, repository);
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI uri = URI.create("http://127.0.0.1:" + server.boundPort() + "/api/data-export");
            HttpResponse<String> missingCsrf = client.send(request(uri, "alice-session", false, null),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(403, missingCsrf.statusCode());

            HttpResponse<String> wrongOrigin = client.send(request(uri, "alice-session", true, "https://attacker.invalid"),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(403, wrongOrigin.statusCode());

            for (int i = 0; i < 3; i++) {
                HttpResponse<byte[]> response = client.send(request(uri, "alice-session", true, null),
                    HttpResponse.BodyHandlers.ofByteArray());
                assertEquals(200, response.statusCode());
                assertTrue(response.headers().firstValue("Content-Disposition").orElse("").contains("attachment"));
                JsonNode body = JSON.readTree(response.body());
                assertEquals("alice@example.test", body.path("profile").path("email").asText());
                assertFalse(new String(response.body(), java.nio.charset.StandardCharsets.UTF_8).contains("bob@example.test"));
            }
            HttpResponse<String> limited = client.send(request(uri, "alice-session", true, null),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(429, limited.statusCode());
            assertEquals("86400", limited.headers().firstValue("Retry-After").orElse(""));
        } finally {
            server.stop();
            database.close();
        }
    }

    @Test
    void exportRateLimitAllowsThreeRequestsPerRollingDay() {
        String user = "export-rate-" + java.util.UUID.randomUUID();
        long now = 1_000_000L;
        assertTrue(ChatServer.allowDataExport(user, now));
        assertTrue(ChatServer.allowDataExport(user, now + 1));
        assertTrue(ChatServer.allowDataExport(user, now + 2));
        assertFalse(ChatServer.allowDataExport(user, now + 3));
        assertTrue(ChatServer.allowDataExport(user, now + 24L * 60L * 60L * 1000L + 3));
    }

    private static HttpRequest request(URI uri, String session, boolean csrf, String origin) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
            .header("Content-Type", "application/json")
            .header("Origin", origin == null ? uri.getScheme() + "://" + uri.getAuthority() : origin)
            .POST(HttpRequest.BodyPublishers.noBody())
            .header("Cookie", "primesupa_session=" + session + (csrf ? "; primesupa_csrf=" + CSRF : ""));
        if (csrf) builder.header("X-CSRF-Token", CSRF);
        return builder.build();
    }

    private static final class ObjectNodeAssert {
        final String json;
        ObjectNodeAssert(com.fasterxml.jackson.databind.JsonNode node) { json = node.toString(); }
    }

    private static final class FakeExportRepository implements ChatServer.DataExportRepository {
        @Override public boolean isReady() { return true; }
        @Override public AuthService.User authenticate(String token) {
            if ("alice-session".equals(token)) return new AuthService.User("user-a", "alice@example.test", "Alice", "", true);
            if ("bob-session".equals(token)) return new AuthService.User("user-b", "bob@example.test", "Bob", "", true);
            return null;
        }
        @Override public Document findUser(String ownerId) {
            String email = "user-a".equals(ownerId) ? "alice@example.test" : "bob@example.test";
            String name = "user-a".equals(ownerId) ? "Alice" : "Bob";
            return new Document("_id", ownerId).append("email", email).append("displayName", name)
                .append("passwordHash", "never-export-this-hash").append("passwordSalt", "never-export-this-salt")
                .append("googleSub", "private-google-sub").append("sessionToken", "alice-session-token")
                .append("tokenHash", "private-token-hash").append("emailVerified", true);
        }
        @Override public List<Document> conversations(String ownerId) {
            String name = "user-a".equals(ownerId) ? "Alice" : "Bob";
            return List.of(new Document("_id", "internal-chat-id-" + ownerId)
                .append("ownerId", ownerId).append("title", name + " private chat"));
        }
        @Override public List<Document> messages(String ownerId, String conversationId) {
            String name = "user-a".equals(ownerId) ? "Alice" : "Bob";
            return List.of(new Document("_id", "internal-message-id").append("ownerId", ownerId)
                .append("conversationId", conversationId).append("role", "assistant")
                .append("content", name + " feedback").append("feedback", "down")
                .append("feedbackReason", "Not helpful").append("feedbackText", "Please improve."));
        }
        @Override public List<Document> memories(String ownerId) {
            return List.of(new Document("_id", "memory-id").append("ownerId", ownerId)
                .append("content", ("user-a".equals(ownerId) ? "Alice" : "Bob") + " memory"));
        }
        @Override public List<Document> images(String ownerId) {
            return List.of(new Document("ownerId", ownerId).append("fileName",
                ("user-a".equals(ownerId) ? "alice" : "bob") + "-image.webp")
                .append("data", new byte[] {1, 2, 3}));
        }
        @Override public List<Document> pdfs(String ownerId) {
            return List.of(new Document("ownerId", ownerId).append("fileName",
                ("user-a".equals(ownerId) ? "alice" : "bob") + "-report.pdf")
                .append("data", new byte[] {4, 5, 6}));
        }
        @Override public List<Document> supportTickets(String ownerId) {
            String prefix = "user-a".equals(ownerId) ? "Alice" : "Bob";
            return List.of(new Document("ticketId", "user-a".equals(ownerId) ? "PS-ALICE1" : "PS-BOB123")
                .append("email", "user-a".equals(ownerId) ? "alice@example.test" : "bob@example.test")
                .append("name", prefix).append("category", "Bug report")
                .append("subject", prefix + " support subject")
                .append("message", prefix + " support message").append("status", "new"));
        }
    }
}
