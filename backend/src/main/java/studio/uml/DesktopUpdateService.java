package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpExchange;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.function.BooleanSupplier;

/**
 * Authenticated proxy for desktop release metadata and assets stored in the GitHub repository.
 * Only signed-in Primesupa users can reach it. An optional GitHub credential stays server-side only; desktop clients authenticate with their existing Primesupa session.
 */
final class DesktopUpdateService {
    static final String PREFIX = "/api/desktop/updates/";
    private static final String RELEASES_API =
        "https://api.github.com/repos/Primesupa/Primesupaai/releases";
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final long CACHE_MILLIS = Duration.ofMinutes(2).toMillis();

    @FunctionalInterface
    interface SessionAuthenticator {
        AuthService.User authenticate(String rawToken);
    }

    interface ReleaseSource {
        JsonNode releases() throws Exception;
        AssetResponse asset(long assetId) throws Exception;
    }

    record AssetResponse(int statusCode, String contentType, long contentLength, InputStream body) {}

    private record CachedRelease(JsonNode release, long expiresAt) {}

    private final SessionAuthenticator authenticator;
    private final BooleanSupplier schemaReady;
    private final ReleaseSource source;
    private volatile CachedRelease cachedRelease;

    DesktopUpdateService(AuthService authService, BooleanSupplier schemaReady, String githubToken) {
        this(authService == null ? token -> null : authService::authenticate, schemaReady,
            new GitHubReleaseSource(githubToken));
    }

    DesktopUpdateService(SessionAuthenticator authenticator, BooleanSupplier schemaReady, ReleaseSource source) {
        this.authenticator = authenticator == null ? token -> null : authenticator;
        this.schemaReady = schemaReady == null ? () -> false : schemaReady;
        this.source = source;
    }

    void handle(HttpExchange exchange) throws IOException {
        exchange.getResponseHeaders().set("Cache-Control", "private, no-store");
        exchange.getResponseHeaders().set("Vary", "Cookie");
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        String method = exchange.getRequestMethod();
        if (!"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method)) {
            sendError(exchange, 405, "GET required.");
            return;
        }
        if (!schemaReady.getAsBoolean()) {
            sendError(exchange, 503, "Account service is temporarily unavailable.");
            return;
        }
        try {
            AuthService.User user = authenticator.authenticate(cookie(exchange, "primesupa_session"));
            if (user == null) {
                sendError(exchange, 401, "Sign in to check for desktop updates.");
                return;
            }
            if (source == null) {
                sendError(exchange, 503, "Private desktop updates are not configured.");
                return;
            }
            String path = exchange.getRequestURI().getPath();
            if (path == null || !path.startsWith(PREFIX)) {
                sendError(exchange, 404, "Update resource not found.");
                return;
            }
            String requestedName = path.substring(PREFIX.length());
            JsonNode release = latestDesktopRelease();
            if (release == null) {
                sendError(exchange, 404, "No desktop release is available.");
                return;
            }
            if ("release.json".equals(requestedName)) {
                sendReleaseInfo(exchange, release, method);
                return;
            }
            if (!safeAssetName(requestedName)) {
                sendError(exchange, 404, "Update resource not found.");
                return;
            }
            JsonNode asset = findAsset(release, requestedName);
            if (asset == null) {
                sendError(exchange, 404, "Update resource not found.");
                return;
            }
            long assetId = asset.path("id").asLong(-1);
            if (assetId <= 0) {
                sendError(exchange, 502, "The release asset is unavailable.");
                return;
            }
            AssetResponse response = source.asset(assetId);
            if (response == null || response.statusCode() != 200 || response.body() == null) {
                if (response != null && response.body() != null) response.body().close();
                sendError(exchange, 502, "The release asset could not be retrieved.");
                return;
            }
            exchange.getResponseHeaders().set("Content-Type",
                requestedName.endsWith(".yml") ? "text/yaml; charset=utf-8" : "application/octet-stream");
            exchange.getResponseHeaders().set("Content-Disposition", "attachment; filename=\"" + requestedName + "\"");
            if (response.contentLength() >= 0)
                exchange.getResponseHeaders().set("Content-Length", Long.toString(response.contentLength()));
            if ("HEAD".equalsIgnoreCase(method)) {
                response.body().close();
                exchange.sendResponseHeaders(200, -1);
                return;
            }
            exchange.sendResponseHeaders(200, response.contentLength() >= 0 ? response.contentLength() : 0);
            try (InputStream body = response.body()) {
                body.transferTo(exchange.getResponseBody());
            } finally {
                exchange.getResponseBody().close();
            }
        } catch (Exception error) {
            System.err.println("Desktop update request failed (" + error.getClass().getSimpleName() + ").");
            if (exchange.getResponseCode() < 0) sendError(exchange, 502, "The update service could not complete this request.");
        }
    }

    private JsonNode latestDesktopRelease() throws Exception {
        long now = System.currentTimeMillis();
        CachedRelease cached = cachedRelease;
        if (cached != null && cached.expiresAt() > now) return cached.release();
        synchronized (this) {
            cached = cachedRelease;
            if (cached != null && cached.expiresAt() > now) return cached.release();
            JsonNode releases = source.releases();
            JsonNode selected = null;
            if (releases != null && releases.isArray()) {
                for (JsonNode candidate : releases) {
                    if (candidate.path("draft").asBoolean(true) || candidate.path("prerelease").asBoolean(false)) continue;
                    String tag = candidate.path("tag_name").asText("");
                    if (!tag.matches("desktop-v\\d+\\.\\d+\\.\\d+")) continue;
                    if (selected == null || compareTags(tag, selected.path("tag_name").asText("")) > 0) selected = candidate;
                }
            }
            if (selected == null) return null;
            JsonNode stableCopy = selected.deepCopy();
            cachedRelease = new CachedRelease(stableCopy, now + CACHE_MILLIS);
            return stableCopy;
        }
    }

    private static int compareTags(String left, String right) {
        String[] a = left.substring("desktop-v".length()).split("\\.");
        String[] b = right.substring("desktop-v".length()).split("\\.");
        for (int i = 0; i < 3; i++) {
            int compared = Integer.compare(Integer.parseInt(a[i]), Integer.parseInt(b[i]));
            if (compared != 0) return compared;
        }
        return 0;
    }

    private static JsonNode findAsset(JsonNode release, String name) {
        JsonNode assets = release.path("assets");
        if (!assets.isArray()) return null;
        for (JsonNode asset : assets) if (name.equals(asset.path("name").asText())) return asset;
        return null;
    }

    static boolean safeAssetName(String name) {
        return name != null && name.length() <= 180
            && name.matches("[A-Za-z0-9][A-Za-z0-9._-]*")
            && !name.contains("..");
    }

    private static void sendReleaseInfo(HttpExchange exchange, JsonNode release, String method) throws IOException {
        ObjectNode info = JSON.createObjectNode()
            .put("tag_name", release.path("tag_name").asText(""))
            .put("version", release.path("tag_name").asText("").replaceFirst("^desktop-v", ""))
            .put("body", release.path("body").asText(""));
        ArrayNode names = info.putArray("assets");
        JsonNode assets = release.path("assets");
        if (assets.isArray()) {
            for (JsonNode asset : assets) {
                String name = asset.path("name").asText("");
                if (safeAssetName(name)) names.add(name);
            }
        }
        sendBytes(exchange, 200, JSON.writeValueAsBytes(info), "application/json; charset=utf-8", method);
    }

    private static String cookie(HttpExchange exchange, String name) {
        String header = exchange.getRequestHeaders().getFirst("Cookie");
        if (header == null) return "";
        for (String part : header.split(";")) {
            String[] pair = part.trim().split("=", 2);
            if (pair.length == 2 && name.equals(pair[0])) return pair[1];
        }
        return "";
    }

    private static void sendError(HttpExchange exchange, int status, String message) throws IOException {
        ObjectNode body = JSON.createObjectNode().put("error", message);
        sendBytes(exchange, status, JSON.writeValueAsBytes(body), "application/json; charset=utf-8",
            exchange.getRequestMethod());
    }

    private static void sendBytes(HttpExchange exchange, int status, byte[] body, String contentType,
                                  String method) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.getResponseHeaders().set("Content-Length", Integer.toString(body.length));
        if ("HEAD".equalsIgnoreCase(method)) {
            exchange.sendResponseHeaders(status, -1);
            return;
        }
        exchange.sendResponseHeaders(status, body.length);
        try (var output = exchange.getResponseBody()) {
            output.write(body);
        }
    }

    private static final class GitHubReleaseSource implements ReleaseSource {
        private final String token;
        private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

        GitHubReleaseSource(String token) {
            this.token = token == null ? "" : token.strip();
        }

        // The token is optional: public repositories serve release data without one.
        private String[] authHeaders(String accept) {
            java.util.List<String> headers = new java.util.ArrayList<>(java.util.List.of(
                "Accept", accept, "X-GitHub-Api-Version", "2022-11-28", "User-Agent", "Primesupa-Update-Service"));
            if (!token.isEmpty()) headers.addAll(java.util.List.of("Authorization", "Bearer " + token));
            return headers.toArray(new String[0]);
        }

        @Override public JsonNode releases() throws Exception {
            HttpRequest request = HttpRequest.newBuilder(URI.create(RELEASES_API + "?per_page=100"))
                .timeout(Duration.ofSeconds(20))
                .headers(authHeaders("application/vnd.github+json"))
                .GET().build();
            HttpResponse<String> response = client.send(request,
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() != 200) throw new IOException("Private release metadata unavailable.");
            return JSON.readTree(response.body());
        }

        @Override public AssetResponse asset(long assetId) throws Exception {
            URI uri = URI.create(RELEASES_API + "/assets/" + assetId);
            HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofMinutes(5))
                .headers(authHeaders("application/octet-stream"))
                .GET().build();
            HttpResponse<InputStream> response = client.send(request,
                HttpResponse.BodyHandlers.ofInputStream());
            // GitHub answers with a redirect to signed storage. Follow it ourselves WITHOUT the token,
            // because the storage host rejects a second credential and must never receive ours.
            int hops = 0;
            while (response.statusCode() / 100 == 3 && hops++ < 3) {
                String location = response.headers().firstValue("Location").orElse("");
                response.body().close();
                URI target = uri.resolve(location);
                if (!"https".equalsIgnoreCase(target.getScheme())) throw new IOException("Unsafe redirect.");
                HttpRequest next = HttpRequest.newBuilder(target)
                    .timeout(Duration.ofMinutes(5))
                    .header("Accept", "application/octet-stream")
                    .header("User-Agent", "Primesupa-Private-Update-Service")
                    .GET().build();
                response = client.send(next, HttpResponse.BodyHandlers.ofInputStream());
            }
            long length = response.headers().firstValueAsLong("Content-Length").orElse(-1);
            return new AssetResponse(response.statusCode(),
                response.headers().firstValue("Content-Type").orElse("application/octet-stream"),
                length, response.body());
        }
    }
}
