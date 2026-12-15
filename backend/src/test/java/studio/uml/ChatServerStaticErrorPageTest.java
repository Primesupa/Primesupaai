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

class ChatServerStaticErrorPageTest {
    @Test
    void missingPagesReturnTheFriendly404AndUnreadablePagesReturnTheFriendly500() throws Exception {
        Path frontend = Files.createTempDirectory("primesupa-static-errors");
        Files.copy(Path.of("..", "frontend", "404.html"), frontend.resolve("404.html"));
        Files.copy(Path.of("..", "frontend", "500.html"), frontend.resolve("500.html"));
        Files.write(frontend.resolve("broken.html"), new byte[] {(byte) 0xff});
        ChatServer server = new ChatServer(null, null, frontend, "", MongoDatabaseService.disabled());
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI base = URI.create("http://127.0.0.1:" + server.boundPort());
            HttpResponse<String> notFound = client.send(
                HttpRequest.newBuilder(base.resolve("/missing-page")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(404, notFound.statusCode());
            assertTrue(notFound.headers().firstValue("Content-Type").orElse("").startsWith("text/html"));
            assertTrue(notFound.body().contains("This page isn’t here"));
            assertTrue(notFound.body().contains("Return to Primesupa"));

            HttpResponse<String> serverError = client.send(
                HttpRequest.newBuilder(base.resolve("/broken.html")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(500, serverError.statusCode());
            assertTrue(serverError.headers().firstValue("Content-Type").orElse("").startsWith("text/html"));
            assertTrue(serverError.body().contains("Something went wrong"));
            assertTrue(serverError.body().contains("Your work is safe"));
            assertTrue(serverError.body().contains("Return to Primesupa"));
        } finally {
            server.stop();
            try (Stream<Path> paths = Files.walk(frontend)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
            }
        }
    }
    @Test
    void standaloneLegalStylesheetIsServedWithSameOriginStylePolicy() throws Exception {
        Path frontend = Files.createTempDirectory("primesupa-legal-static");
        Files.writeString(frontend.resolve("legal.css"), "body{color:#fff}");
        ChatServer server = new ChatServer(null, null, frontend, "", MongoDatabaseService.disabled());
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI base = URI.create("http://127.0.0.1:" + server.boundPort());
            HttpResponse<String> response = client.send(
                HttpRequest.newBuilder(base.resolve("/legal.css")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(200, response.statusCode());
            assertTrue(response.headers().firstValue("Content-Type").orElse("").startsWith("text/css"));
            assertTrue(response.headers().firstValue("Content-Security-Policy").orElse("").contains("style-src 'self'"));
            assertEquals("body{color:#fff}", response.body());
        } finally {
            server.stop();
            try (Stream<Path> paths = Files.walk(frontend)) {
                for (Path path : paths.sorted(Comparator.reverseOrder()).toList()) Files.deleteIfExists(path);
            }
        }
    }
}
