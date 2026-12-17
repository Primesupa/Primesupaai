package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.Map;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class AuthConfigReadinessTest {
    @Test
    void authConfigEndpointReturnsPublicConfigurationWhileSchemaIsStarting() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "public-google-client-id", EmailService.disabled(),
                "otp-secret", "public-turnstile-site-key", "turnstile-secret", "google-secret");
            Map<String, String> oauthEnvironment = Map.of(
                "GITHUB_CLIENT_ID", "github-public-id",
                "GITHUB_CLIENT_SECRET", "MOCK_ONLY_NOT_A_SECRET",
                "DISCORD_CLIENT_ID", "discord-public-id");
            ChatServer server = new ChatServer(new GeminiClient("", "gemini-3.5-flash-lite"),
                new WorkspaceService(Path.of("workspace")), Path.of("frontend"), "", database, auth,
                oauthEnvironment, true);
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
                assertTrue(config.path("githubEnabled").asBoolean());
                assertFalse(config.path("discordEnabled").asBoolean());
                assertTrue(config.path("captchaEnabled").asBoolean());
                assertEquals("public-turnstile-site-key", config.path("turnstileSiteKey").asText());
                assertFalse(config.has("csrfToken"));
            } finally {
                server.stop();
            }
        }
    }

    @Test
    void oauthProvidersAreEnabledOnlyWhenBothCredentialsExistAndDisabledStartReturns404() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", EmailService.disabled(), "otp-secret", "", "");
            Map<String, String> environment = Map.of(
                "GITHUB_CLIENT_ID", "github-public-id",
                "GITHUB_CLIENT_SECRET", "MOCK_ONLY_NOT_A_SECRET",
                "DISCORD_CLIENT_ID", "discord-public-id");
            OAuthProviderService oauth = new OAuthProviderService(environment, database, auth, null);
            var config = ChatServer.authConfigPayload(auth, true, "csrf", oauth);
            assertTrue(config.path("githubEnabled").asBoolean());
            assertFalse(config.path("discordEnabled").asBoolean());

            ChatServer server = new ChatServer(null, null, Path.of("frontend"), "", database, auth, Map.of(), true);
            server.start(0);
            try {
                HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("http://127.0.0.1:" + server.boundPort() + "/api/auth/github/start"))
                    .GET().build();
                HttpResponse<String> response = HttpClient.newHttpClient().send(request,
                    HttpResponse.BodyHandlers.ofString());
                assertEquals(404, response.statusCode());
            } finally {
                server.stop();
            }
        }
    }


    @Test
    void publicConfigServesTheCurrentLegalDocumentHashes() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            ChatServer server = new ChatServer(null, null, Path.of("..", "frontend"), "", database, null, Map.of(), true);
            server.start(0);
            try {
                HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("http://127.0.0.1:" + server.boundPort() + "/api/public-config"))
                    .GET().build();
                HttpResponse<String> response = HttpClient.newHttpClient().send(request,
                    HttpResponse.BodyHandlers.ofString());
                JsonNode config = new ObjectMapper().readTree(response.body());
                assertEquals(200, response.statusCode());
                assertEquals("17 December 2026", config.path("lastUpdated").asText());
                assertEquals("973f6e51a36a47fba123d1d804ea08686da3c14e29a797b100f65ffe8ddaf620",
                    config.path("termsSha256").asText());
                assertEquals("8c3578022b0cf14d8296d6cb57d39d27455426f1d77bbbebc9d25954a3a5aedb",
                    config.path("privacySha256").asText());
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
