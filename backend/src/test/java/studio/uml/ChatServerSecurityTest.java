package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ThreadPoolExecutor;
import org.junit.jupiter.api.Test;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;

class ChatServerSecurityTest {
    private static final String OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    private static final String CSRF = "chat-security-csrf";

    @Test
    void chatRequiresCsrfAndSameOrigin() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            ChatServer server = newServer(database);
            server.start(0);
            try {
                URI uri = chatUri(server);
                HttpClient client = HttpClient.newHttpClient();
                HttpResponse<String> missingCsrf = client.send(request(uri, false, null),
                    HttpResponse.BodyHandlers.ofString());
                assertEquals(403, missingCsrf.statusCode());
                HttpResponse<String> wrongOrigin = client.send(request(uri, true, "https://attacker.invalid"),
                    HttpResponse.BodyHandlers.ofString());
                assertEquals(403, wrongOrigin.statusCode());
            } finally {
                server.stop();
            }
        }
    }

    @Test
    void chatRejectsTheTwentyFirstRequestInOneMinuteWithRetryAfter() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            ChatServer server = newServer(database);
            server.start(0);
            try {
                URI uri = chatUri(server);
                HttpClient client = HttpClient.newHttpClient();
                for (int i = 0; i < 20; i++) {
                    HttpResponse<String> response = client.send(request(uri, true, null),
                        HttpResponse.BodyHandlers.ofString());
                    assertEquals(502, response.statusCode(), "request " + (i + 1) + " should reach the failing test model");
                }
                HttpResponse<String> blocked = client.send(request(uri, true, null),
                    HttpResponse.BodyHandlers.ofString());
                assertEquals(429, blocked.statusCode());
                assertNotNull(blocked.headers().firstValue("Retry-After").orElse(null));
                assertTrue(blocked.body().contains("sending messages too quickly"));
            } finally {
                server.stop();
            }
        }
    }

    @Test
    void chatConcurrencyPermitIsReleasedAfterHandlerException() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            ChatServer server = newServer(database);
            server.start(0);
            try {
                URI uri = chatUri(server);
                HttpClient client = HttpClient.newHttpClient();
                for (int i = 0; i < 3; i++) {
                    HttpResponse<String> response = client.send(request(uri, true, null),
                        HttpResponse.BodyHandlers.ofString());
                    assertEquals(502, response.statusCode(), "a prior handler exception must release its slot");
                }
            } finally {
                server.stop();
            }
        }
    }

    @Test
    void httpExecutorUsesTwelveWorkersAndSixtyFourQueuedRequests() {
        ThreadPoolExecutor executor = ChatServer.createHttpExecutor(12, 64);
        try {
            assertEquals(12, executor.getCorePoolSize());
            assertEquals(12, executor.getMaximumPoolSize());
            assertInstanceOf(java.util.concurrent.ArrayBlockingQueue.class, executor.getQueue());
            assertEquals(64, executor.getQueue().remainingCapacity());
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void saturatedHttpExecutorReturns503InsteadOfDroppingTheExchange() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        ThreadPoolExecutor executor = ChatServer.createHttpExecutor(1, 1);
        CountDownLatch firstEntered = new CountDownLatch(1);
        CountDownLatch releaseFirst = new CountDownLatch(1);
        ChatServer.registerContext(server, "/busy", exchange -> {
            firstEntered.countDown();
            try {
                releaseFirst.await(5, TimeUnit.SECONDS);
                byte[] body = "ok".getBytes(java.nio.charset.StandardCharsets.UTF_8);
                exchange.sendResponseHeaders(200, body.length);
                try (var output = exchange.getResponseBody()) { output.write(body); }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                exchange.close();
            }
        });
        server.setExecutor(executor);
        server.start();
        try {
            URI uri = URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/busy");
            HttpClient client = HttpClient.newHttpClient();
            HttpRequest request = HttpRequest.newBuilder(uri).GET().build();
            CompletableFuture<HttpResponse<String>> first = client.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            assertTrue(firstEntered.await(5, TimeUnit.SECONDS));
            CompletableFuture<HttpResponse<String>> second = client.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            while (executor.getQueue().size() != 1 && System.nanoTime() < deadline) Thread.sleep(5);
            assertEquals(1, executor.getQueue().size(), "second exchange should occupy the bounded queue");
            HttpResponse<String> rejected = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertEquals(503, rejected.statusCode());
            assertEquals("1", rejected.headers().firstValue("Retry-After").orElse(""));
            assertTrue(rejected.body().contains("Server busy, please retry"));
            releaseFirst.countDown();
            assertEquals(200, first.get(5, TimeUnit.SECONDS).statusCode());
            assertEquals(200, second.get(5, TimeUnit.SECONDS).statusCode());
        } finally {
            releaseFirst.countDown();
            server.stop(0);
            executor.shutdownNow();
        }
    }

    @Test
    void unresolvedRemoteSocketAddressDoesNotCrashAuthenticationClientIpResolution() {
        assertEquals("proxy.internal", ChatServer.remoteAddressIp(
            InetSocketAddress.createUnresolved("proxy.internal", 443)));
        assertEquals("unknown", ChatServer.remoteAddressIp(null));
        assertEquals("127.0.0.1", ChatServer.remoteAddressIp(new InetSocketAddress("127.0.0.1", 443)));
    }

    @Test
    void publicHealthContainsOnlyLivenessAndDatabaseReadiness() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            ChatServer server = new ChatServer(null, null, Path.of("."), "", database);
            server.start(0);
            try {
                URI uri = URI.create("http://127.0.0.1:" + server.boundPort() + "/api/health");
                HttpResponse<String> response = HttpClient.newHttpClient().send(
                    HttpRequest.newBuilder(uri).GET().build(), HttpResponse.BodyHandlers.ofString());
                assertEquals(200, response.statusCode());
                var health = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response.body());
                assertEquals(3, health.size());
                assertTrue(health.path("ok").asBoolean());
                assertEquals("primesupa", health.path("service").asText());
                assertFalse(health.path("databaseReady").asBoolean());
                assertFalse(health.has("model"));
                assertFalse(health.has("tools"));
                assertFalse(health.has("webResearchConfigured"));
            } finally {
                server.stop();
            }
        }
    }

    private static ChatServer newServer(MongoDatabaseService database) {
        AuthService auth = new AuthService(database, "");
        ChatServer.ChatRepository repository = new ChatServer.ChatRepository() {
            @Override public boolean isReady() { return true; }
            @Override public AuthService.User authenticate(String token) {
                return "owner-session".equals(token)
                    ? new AuthService.User(OWNER_ID, "owner@example.test", "Owner", "", true) : null;
            }
            @Override public org.bson.Document find(String ownerId, String chatId) { return null; }
            @Override public void create(org.bson.Document conversation) { }
        };
        return new ChatServer(null, null, Path.of("."), "", database, auth,
            null, null, repository, null);
    }

    private static URI chatUri(ChatServer server) {
        return URI.create("http://127.0.0.1:" + server.boundPort() + "/api/chat");
    }

    private static HttpRequest request(URI uri, boolean includeCsrf, String origin) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
            .header("Content-Type", "application/json")
            .header("Origin", origin == null ? uri.getScheme() + "://" + uri.getAuthority() : origin)
            .POST(HttpRequest.BodyPublishers.ofString("{\"message\":\"hello there\"}"));
        String cookie = "primesupa_session=owner-session";
        if (includeCsrf) {
            cookie += "; primesupa_csrf=" + CSRF;
            builder.header("X-CSRF-Token", CSRF);
        }
        builder.header("Cookie", cookie);
        return builder.build();
    }
}
