package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

class ChatServerPdfVendorTest {
    @Test
    void servesPinnedPdfViewerModulesWithCorrectMimeAndImmutableCaching() throws Exception {
        Path frontend = Files.createTempDirectory("primesupa-pdf-vendor");
        ChatServer server = new ChatServer(null, null, frontend, "", MongoDatabaseService.disabled());
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI base = URI.create("http://127.0.0.1:" + server.boundPort());
            for (String file : new String[] {"build/pdf.mjs", "build/pdf.worker.mjs"}) {
                HttpResponse<String> response = client.send(
                    HttpRequest.newBuilder(base.resolve("/vendor/pdfjs/6.5.438/" + file)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
                assertEquals(200, response.statusCode());
                assertTrue(response.headers().firstValue("Content-Type").orElse("").startsWith("text/javascript"));
                assertTrue(response.headers().firstValue("Cache-Control").orElse("").contains("immutable"));
                assertTrue(response.body().length() > 1000);
            }
            HttpResponse<byte[]> missing = client.send(
                HttpRequest.newBuilder(URI.create(base + "/vendor/pdfjs/6.5.438/%2e%2e/%2e%2e/%2e%2e/etc/passwd")).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(404, missing.statusCode());
        } finally {
            server.stop();
            try (Stream<Path> paths = Files.walk(frontend)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
            }
        }
    }

    @Test
    void servesFrontendJavaScriptModulesWithJavaScriptMimeType() throws Exception {
        Path frontend = Files.createTempDirectory("primesupa-static-module");
        Files.writeString(frontend.resolve("pdf-viewer.mjs"), "export const viewerReady = true;");
        ChatServer server = new ChatServer(null, null, frontend, "", MongoDatabaseService.disabled());
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI module = URI.create("http://127.0.0.1:" + server.boundPort() + "/pdf-viewer.mjs");
            HttpResponse<String> response = client.send(
                HttpRequest.newBuilder(module).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, response.statusCode());
            assertTrue(response.headers().firstValue("Content-Type").orElse("").startsWith("text/javascript"));
            assertTrue(response.body().contains("viewerReady"));
        } finally {
            server.stop();
            try (Stream<Path> paths = Files.walk(frontend)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
            }
        }
    }
}
