package studio.uml;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.io.ByteArrayInputStream;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class DesktopUpdateServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final AuthService.User USER =
        new AuthService.User("owner-a", "owner@example.test", "Owner", "", true);

    @Test
    void requiresAnAuthenticatedPrimesupaSession() throws Exception {
        FakeReleases releases = new FakeReleases();
        try (Harness harness = new Harness(token -> null, releases)) {
            HttpResponse<String> response = harness.get("latest.yml", null);
            assertEquals(401, response.statusCode());
            assertEquals(0, releases.metadataRequests.get());
        }
    }

    @Test
    void servesPrivateMetadataAndOnlyAssetsFromTheSelectedDesktopRelease() throws Exception {
        FakeReleases releases = new FakeReleases();
        try (Harness harness = new Harness(token -> "valid-session".equals(token) ? USER : null, releases)) {
            HttpResponse<String> metadata = harness.get("latest.yml", "valid-session");
            assertEquals(200, metadata.statusCode());
            assertTrue(metadata.body().contains("version: 1.0.2"));
            assertEquals(1, releases.metadataRequests.get());

            HttpResponse<String> info = harness.get("release.json", "valid-session");
            assertEquals(200, info.statusCode());
            assertTrue(info.body().contains("\"tag_name\":\"desktop-v1.0.2\""));
            assertFalse(info.body().contains("browser_download_url"));

            HttpResponse<String> asset = harness.get("Primesupa-win-x64.exe", "valid-session");
            assertEquals(200, asset.statusCode());
            assertEquals("installer-bytes", asset.body());
            assertEquals("attachment; filename=\"Primesupa-win-x64.exe\"",
                asset.headers().firstValue("Content-Disposition").orElse(""));
            assertEquals(2, releases.assetRequests.get());
        }
    }

    @Test
    void refusesUnknownAndUnsafeAssetNames() throws Exception {
        FakeReleases releases = new FakeReleases();
        try (Harness harness = new Harness(token -> USER, releases)) {
            assertEquals(404, harness.get("unknown.exe", "valid-session").statusCode());
            assertFalse(DesktopUpdateService.safeAssetName("../latest.yml"));
            assertFalse(DesktopUpdateService.safeAssetName("folder/file.exe"));
            assertTrue(DesktopUpdateService.safeAssetName("Primesupa-win-x64.exe"));
        }
    }

    @Test
    void selectsTheHighestStableDesktopVersionAndIgnoresWebReleases() throws Exception {
        FakeReleases releases = new FakeReleases();
        var selected = releases.releases().deepCopy();
        ArrayNode list = (ArrayNode) selected;
        list.add(JSON.createObjectNode().put("tag_name", "v1.9.9").put("draft", false));
        list.add(JSON.createObjectNode().put("tag_name", "desktop-v1.0.3").put("draft", false).put("prerelease", false)
            .put("body", "Newest desktop release").set("assets", JSON.createArrayNode()));
        try (Harness harness = new Harness(token -> USER, new FakeReleases(list))) {
            HttpResponse<String> info = harness.get("release.json", "valid-session");
            assertEquals(200, info.statusCode());
            assertTrue(info.body().contains("desktop-v1.0.3"));
        }
    }

    private static final class FakeReleases implements DesktopUpdateService.ReleaseSource {
        final AtomicInteger metadataRequests = new AtomicInteger();
        final AtomicInteger assetRequests = new AtomicInteger();
        final ArrayNode releases;

        FakeReleases() {
            ObjectNode assetMetadata = JSON.createObjectNode().put("name", "latest.yml").put("id", 1);
            ObjectNode installer = JSON.createObjectNode().put("name", "Primesupa-win-x64.exe").put("id", 2);
            ObjectNode release = JSON.createObjectNode().put("tag_name", "desktop-v1.0.2")
                .put("draft", false).put("prerelease", false).put("body", "Private update notes");
            ArrayNode assets = release.putArray("assets");
            assets.add(assetMetadata);
            assets.add(installer);
            releases = JSON.createArrayNode().add(release);
        }

        FakeReleases(ArrayNode releases) { this.releases = releases; }

        @Override public com.fasterxml.jackson.databind.JsonNode releases() {
            metadataRequests.incrementAndGet();
            return releases;
        }

        @Override public DesktopUpdateService.AssetResponse asset(long id) {
            assetRequests.incrementAndGet();
            String body = id == 1 ? "version: 1.0.2\n" : "installer-bytes";
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            return new DesktopUpdateService.AssetResponse(200, "application/octet-stream", bytes.length,
                new ByteArrayInputStream(bytes));
        }
    }

    private static final class Harness implements AutoCloseable {
        private final HttpServer server;
        private final URI base;

        Harness(DesktopUpdateService.SessionAuthenticator authenticator,
                DesktopUpdateService.ReleaseSource source) throws Exception {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            DesktopUpdateService service = new DesktopUpdateService(authenticator, () -> true, source);
            server.createContext(DesktopUpdateService.PREFIX, service::handle);
            server.start();
            base = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + DesktopUpdateService.PREFIX);
        }

        HttpResponse<String> get(String resource, String session) throws Exception {
            HttpRequest.Builder request = HttpRequest.newBuilder(base.resolve(resource)).GET();
            if (session != null) request.header("Cookie", "primesupa_session=" + session);
            return HttpClient.newHttpClient().send(request.build(), HttpResponse.BodyHandlers.ofString());
        }

        @Override public void close() { server.stop(0); }
    }
}
