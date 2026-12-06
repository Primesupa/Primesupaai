package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicReference;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class ChatServerFeedbackTest {
    private static final String CHAT_ID = "11111111-1111-4111-8111-111111111111";
    private static final String MESSAGE_ID = "22222222-2222-4222-8222-222222222222";
    private static final String CSRF = "feedback-csrf-token";

    @Test
    void feedbackEndpointValidatesCsrfOwnershipAndPersistsAllowedValues() throws Exception {
        MongoDatabaseService database = MongoDatabaseService.disabled();
        AtomicReference<Document> saved = new AtomicReference<>();
        ChatServer.FeedbackRepository repository = new ChatServer.FeedbackRepository() {
            @Override public boolean isReady() { return true; }
            @Override public AuthService.User authenticate(String token) {
                if ("owner-session".equals(token)) return new AuthService.User("owner-a", "owner@example.test", "Owner", "", true);
                if ("other-session".equals(token)) return new AuthService.User("owner-b", "other@example.test", "Other", "", true);
                return null;
            }
            @Override public boolean update(String ownerId, String chatId, String messageId,
                                            String feedback, String reason, String text) {
                if (!"owner-a".equals(ownerId) || !CHAT_ID.equals(chatId) || !MESSAGE_ID.equals(messageId)) return false;
                saved.set(new Document("ownerId", ownerId).append("conversationId", chatId)
                    .append("_id", messageId).append("feedback", feedback)
                    .append("feedbackReason", reason).append("feedbackText", text));
                return true;
            }
        };
        ChatServer server = new ChatServer(null, null, Path.of("."), "", database, null, null, repository);
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI uri = URI.create("http://127.0.0.1:" + server.boundPort()
                + "/api/message-feedback/" + CHAT_ID + "/" + MESSAGE_ID);

            HttpResponse<String> missingCsrf = client.send(request(uri, "owner-session", null, null,
                "{\"feedback\":\"up\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(403, missingCsrf.statusCode());

            HttpResponse<String> invalidOrigin = client.send(request(uri, "owner-session", true, "https://attacker.invalid",
                "{\"feedback\":\"up\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(403, invalidOrigin.statusCode());

            HttpResponse<String> invalid = client.send(request(uri, "owner-session", true, null,
                "{\"feedback\":\"down\",\"reason\":\"Invented\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(400, invalid.statusCode());

            HttpResponse<String> otherOwner = client.send(request(uri, "other-session", true, null,
                "{\"feedback\":\"up\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(404, otherOwner.statusCode());

            HttpResponse<String> anonymous = client.send(request(uri, null, true, null,
                "{\"feedback\":\"up\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(404, anonymous.statusCode());

            HttpResponse<String> accepted = client.send(request(uri, "owner-session", true, null,
                "{\"feedback\":\"down\",\"reason\":\"Too long\",\"text\":\"Please shorten this answer.\"}"),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(200, accepted.statusCode());
            assertEquals("down", saved.get().getString("feedback"));
            assertEquals("Too long", saved.get().getString("feedbackReason"));
            assertEquals("Please shorten this answer.", saved.get().getString("feedbackText"));

            String oversized = "x".repeat(501);
            HttpResponse<String> tooLong = client.send(request(uri, "owner-session", true, null,
                "{\"feedback\":\"down\",\"text\":\"" + oversized + "\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(400, tooLong.statusCode());

            HttpResponse<String> toggledOff = client.send(request(uri, "owner-session", true, null,
                "{\"feedback\":null}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, toggledOff.statusCode());
            assertNull(saved.get().getString("feedback"));

            HttpResponse<String> liked = client.send(request(uri, "owner-session", true, null,
                "{\"feedback\":\"up\"}"), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, liked.statusCode());
            assertEquals("up", saved.get().getString("feedback"));
            assertNull(saved.get().getString("feedbackReason"));
        } finally {
            server.stop();
            database.close();
        }
    }

    @Test
    void feedbackRateLimitAllowsTenUpdatesPerMinute() {
        String user = "feedback-rate-test-" + java.util.UUID.randomUUID();
        for (int index = 0; index < 10; index++) {
            assertTrue(ChatServer.allowMessageFeedback(user, 1_000L + index));
        }
        assertFalse(ChatServer.allowMessageFeedback(user, 2_000L));
        assertTrue(ChatServer.allowMessageFeedback(user, 61_001L));
    }

    private static HttpRequest request(URI uri, String session, Boolean csrf, String origin, String body) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
            .header("Content-Type", "application/json")
            .header("Origin", origin == null ? uri.getScheme() + "://" + uri.getAuthority() : origin)
            .POST(HttpRequest.BodyPublishers.ofString(body));
        if (session != null) builder.header("Cookie", "primesupa_session=" + session
            + (csrf == null ? "" : "; primesupa_csrf=" + CSRF));
        else if (csrf != null) builder.header("Cookie", "primesupa_csrf=" + CSRF);
        if (csrf != null) builder.header("X-CSRF-Token", CSRF);
        return builder.build();
    }
}
