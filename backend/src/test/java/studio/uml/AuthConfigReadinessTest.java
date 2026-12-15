package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class AuthConfigReadinessTest {
    @Test
    void authConfigEndpointReturnsPublicConfigurationWhileSchemaIsStarting() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "public-google-client-id", EmailService.disabled(),
                "otp-secret", "public-turnstile-site-key", "turnstile-secret", "google-secret");
            ChatServer server = new ChatServer(new GeminiClient("", "gemini-3.5-flash-lite"),
                new WorkspaceService(Path.of("workspace")), Path.of("frontend"), "", database, auth);
            server.start(0);
            try {
                HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("http://127.0.0.1:" + server.boundPort() + "/api/auth/config"))
                    .GET().build();
                HttpResponse<String> response = HttpClient.newHttpClient().send(request,
                    HttpResponse.BodyHandlers.ofString());
                JsonNode config = new ObjectMapper().readTree(response.body());

                assertEquals(200, response.statusCode());
                assertFalse(config.path("ready").asBoolean());
                assertEquals("public-google-client-id", config.path("googleClientId").asText());
                assertTrue(config.path("captchaEnabled").asBoolean());
                assertEquals("public-turnstile-site-key", config.path("turnstileSiteKey").asText());
                assertFalse(config.has("csrfToken"));
            } finally {
                server.stop();
            }
        }
    }

    @Test
    void csrfTokenIsOnlyIssuedWhenAuthStorageIsReady() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "client", EmailService.disabled(),
                "otp-secret", "", "", "secret");
            var ready = ChatServer.authConfigPayload(auth, true, "csrf-public-random-value");
            assertTrue(ready.path("ready").asBoolean());
            assertEquals("csrf-public-random-value", ready.path("csrfToken").asText());
        }
    }
}
