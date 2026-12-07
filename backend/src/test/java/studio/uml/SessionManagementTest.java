package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class SessionManagementTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String CSRF = "sessions-csrf";

    @Test
    void sessionsListIsOwnerScopedMarksCurrentAndNeverReturnsNetworkLocation() throws Exception {
        FakeSessions sessions = new FakeSessions();
        withServer(sessions, (client, base) -> {
            HttpResponse<String> response = client.send(HttpRequest.newBuilder(base.resolve("/api/auth/sessions"))
                .header("Cookie", "primesupa_session=current-token").GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, response.statusCode());
            JsonNode list = JSON.readTree(response.body()).path("sessions");
            assertEquals(2, list.size());
            assertTrue(list.get(0).path("current").asBoolean());
            assertEquals("Chrome on Windows", list.get(0).path("device").asText());
            assertFalse(response.body().contains("192.0.2.1"));
            assertFalse(response.body().toLowerCase().contains("location"));
            assertFalse(response.body().contains("tokenHash"));
        });
    }

    @Test
    void revokeIsOwnerScopedAndRevokedCookieImmediatelyGets401() throws Exception {
        FakeSessions sessions = new FakeSessions();
        withServer(sessions, (client, base) -> {
            HttpResponse<String> foreign = delete(client, base.resolve("/api/auth/sessions/33333333-3333-4333-8333-333333333333"));
            assertEquals(404, foreign.statusCode());
            HttpResponse<String> revoked = delete(client, base.resolve("/api/auth/sessions/22222222-2222-4222-8222-222222222222"));
            assertEquals(200, revoked.statusCode());
            assertTrue(JSON.readTree(revoked.body()).path("ok").asBoolean());
            HttpResponse<String> next = client.send(HttpRequest.newBuilder(base.resolve("/api/auth/sessions"))
                .header("Cookie", "primesupa_session=other-token").GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(401, next.statusCode());
        });
    }

    @Test
    void revokeAllEndsTheCurrentSessionAndRequiresCsrf() throws Exception {
        FakeSessions sessions = new FakeSessions();
        withServer(sessions, (client, base) -> {
            HttpResponse<String> missingCsrf = client.send(HttpRequest.newBuilder(base.resolve("/api/auth/sessions"))
                .header("Origin", base.getScheme()+"://"+base.getAuthority())
                .header("Cookie", "primesupa_session=current-token").DELETE().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(403, missingCsrf.statusCode());
            HttpResponse<String> all = delete(client, base.resolve("/api/auth/sessions"));
            assertEquals(200, all.statusCode());
            assertEquals(2, JSON.readTree(all.body()).path("revoked").asInt());
            HttpResponse<String> next = client.send(HttpRequest.newBuilder(base.resolve("/api/auth/sessions"))
                .header("Cookie", "primesupa_session=current-token").GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(401, next.statusCode());
        });
    }

    @Test
    void userAgentLabelsAndTenMinuteActivityThrottleArePredictable() {
        assertEquals("Chrome on Windows", ChatServer.sessionDeviceLabel("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36"));
        assertEquals("Safari on iOS", ChatServer.sessionDeviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1"));
        long now = 1_000_000L;
        assertTrue(MongoDatabaseService.shouldTouchSession(null, now));
        assertFalse(MongoDatabaseService.shouldTouchSession(new Date(now - 9*60_000L), now));
        assertTrue(MongoDatabaseService.shouldTouchSession(new Date(now - 10*60_000L), now));
    }

    private static HttpResponse<String> delete(HttpClient client, URI uri) throws Exception {
        return client.send(HttpRequest.newBuilder(uri)
            .header("Origin", uri.getScheme()+"://"+uri.getAuthority())
            .header("Cookie", "primesupa_session=current-token; primesupa_csrf="+CSRF)
            .header("X-CSRF-Token", CSRF).DELETE().build(), HttpResponse.BodyHandlers.ofString());
    }

    private static void withServer(FakeSessions sessions, RequestAction action) throws Exception {
        ChatServer server = new ChatServer(null, null, Path.of("..", "frontend"), "",
            MongoDatabaseService.disabled(), null, null, null, null, null, null, sessions);
        server.start(0);
        try {
            URI base = URI.create("http://127.0.0.1:"+server.boundPort());
            action.run(HttpClient.newHttpClient(), base);
        } finally { server.stop(); }
    }

    @FunctionalInterface private interface RequestAction {
        void run(HttpClient client, URI base) throws Exception;
    }

    private static final class FakeSessions implements ChatServer.SessionRepository {
        private boolean active = true;
        private final List<Document> sessions = new ArrayList<>(List.of(
            new Document("_id","11111111-1111-4111-8111-111111111111").append("createdAt",new Date(1000))
                .append("lastActiveAt",new Date(2000))
                .append("userAgent","Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36")
                .append("remoteIp","192.0.2.1").append("location","Example"),
            new Document("_id","22222222-2222-4222-8222-222222222222").append("createdAt",new Date(3000))
                .append("userAgent","Firefox Android")
        ));
        @Override public boolean isReady(){return true;}
        @Override public AuthService.User authenticate(String token){
            boolean hasSession = "current-token".equals(token)
                ? sessions.stream().anyMatch(item -> "11111111-1111-4111-8111-111111111111".equals(item.getString("_id")))
                : "other-token".equals(token) && sessions.stream().anyMatch(item -> "22222222-2222-4222-8222-222222222222".equals(item.getString("_id")));
            return active && hasSession ? new AuthService.User("owner-a","a@example.test","Alice",null,true):null;
        }
        @Override public String currentSessionId(String token){return "other-token".equals(token)?"22222222-2222-4222-8222-222222222222":"11111111-1111-4111-8111-111111111111";}
        @Override public List<Document> list(String ownerId){return "owner-a".equals(ownerId)?new ArrayList<>(sessions):List.of();}
        @Override public boolean revoke(String ownerId,String id){
            if(!"owner-a".equals(ownerId))return false;
            return sessions.removeIf(item->id.equals(item.getString("_id")));
        }
        @Override public long revokeAll(String ownerId){
            if(!"owner-a".equals(ownerId))return 0;
            long count=sessions.size();sessions.clear();active=false;return count;
        }
    }
}
