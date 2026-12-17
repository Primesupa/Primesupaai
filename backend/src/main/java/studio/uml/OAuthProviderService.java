package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.bson.Document;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Server-side authorization-code OAuth with single-use state, PKCE and verified-email account linking. */
public final class OAuthProviderService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long STATE_TTL_MILLIS = Duration.ofMinutes(10).toMillis();
    private static final long RATE_WINDOW_MILLIS = Duration.ofMinutes(15).toMillis();
    private static final int RATE_LIMIT = 12;
    private static final Map<String, RateWindow> START_WINDOWS = new ConcurrentHashMap<>();
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();

    public record HttpResult(int statusCode, String body) {}
    public record StartResult(String authorizeUrl, String stateValue, Date expiresAt) {}
    private record RateWindow(long startedAt, int count) {}
    private record ProviderConfig(String clientId, String clientSecret) {}
    private record Identity(String id, String email, String displayName) {}

    @FunctionalInterface
    public interface HttpTransport {
        HttpResult send(String method, URI uri, Map<String, String> headers, String body, Duration timeout) throws Exception;
    }

    public interface StateStore {
        void save(Document state);
        Document consume(String stateHash, Date now);
    }

    public interface AccountStore {
        Document findByProvider(String provider, String providerId);
        Document findByEmail(String email);
        Document createProviderUser(Document account);
        Document linkVerifiedProvider(String userId, String expectedEmail, String provider, String providerId, String displayName);
        Document secureLinkUnverifiedProvider(String userId, String expectedEmail, String provider, String providerId, String displayName);
    }

    @FunctionalInterface
    public interface LoginIssuer {
        AuthService.Login create(Document account);
    }

    private final Map<String, ProviderConfig> providers;
    private final StateStore states;
    private final AccountStore accounts;
    private final LoginIssuer loginIssuer;
    private final HttpTransport http;

    public OAuthProviderService(Map<String, String> environment, StateStore states,
                                AccountStore accounts, LoginIssuer loginIssuer, HttpTransport http) {
        Map<String, String> env = environment == null ? Map.of() : environment;
        this.providers = Map.of(
            "github", new ProviderConfig(value(env, "GITHUB_CLIENT_ID"), value(env, "GITHUB_CLIENT_SECRET")),
            "discord", new ProviderConfig(value(env, "DISCORD_CLIENT_ID"), value(env, "DISCORD_CLIENT_SECRET")));
        this.states = states;
        this.accounts = accounts;
        this.loginIssuer = loginIssuer;
        this.http = http == null ? jdkHttpTransport() : http;
        if (states == null || accounts == null || loginIssuer == null)
            throw new IllegalArgumentException("OAuth persistence and login services are required.");
    }

    public OAuthProviderService(Map<String, String> environment, MongoDatabaseService database,
                                AuthService authService, HttpTransport http) {
        this(environment, new StateStore() {
            @Override public void save(Document state) { database.saveOAuthState(state); }
            @Override public Document consume(String hash, Date now) { return database.consumeOAuthState(hash, now); }
        }, new AccountStore() {
            @Override public Document findByProvider(String provider, String providerId) {
                return database.findUserByOAuthProvider(provider, providerId);
            }
            @Override public Document findByEmail(String email) { return database.findUserByEmail(email); }
            @Override public Document createProviderUser(Document account) { return database.createOAuthUser(account); }
            @Override public Document linkVerifiedProvider(String userId, String expectedEmail, String provider, String providerId, String name) {
                return database.linkOAuthIdentity(userId, expectedEmail, provider, providerId, name, true);
            }
            @Override public Document secureLinkUnverifiedProvider(String userId, String expectedEmail, String provider, String providerId, String name) {
                return database.linkOAuthIdentity(userId, expectedEmail, provider, providerId, name, false);
            }
        }, account -> {
            if (authService == null) throw new OAuthException("failed");
            return authService.createOAuthLogin(account);
        }, http);
    }

    public boolean isEnabled(String provider) {
        ProviderConfig config = providers.get(normalizeProvider(provider));
        return config != null && !config.clientId().isBlank() && !config.clientSecret().isBlank();
    }

    public boolean githubEnabled() { return isEnabled("github"); }
    public boolean discordEnabled() { return isEnabled("discord"); }

    public StartResult start(String providerName, String callbackUri, String ip) {
        String provider = normalizeProvider(providerName);
        ProviderConfig config = providers.get(provider);
        if (config == null || config.clientId().isBlank() || config.clientSecret().isBlank())
            throw new OAuthException("disabled");
        enforceStartLimit(ip);

        byte[] stateBytes = new byte[32];
        byte[] verifierBytes = new byte[32];
        RANDOM.nextBytes(stateBytes);
        RANDOM.nextBytes(verifierBytes);
        String state = Base64.getUrlEncoder().withoutPadding().encodeToString(stateBytes);
        String verifier = Base64.getUrlEncoder().withoutPadding().encodeToString(verifierBytes);
        String challenge = base64Url(sha256Bytes(verifier));
        Date expiresAt = new Date(System.currentTimeMillis() + STATE_TTL_MILLIS);
        states.save(new Document("_id", hashState(state)).append("provider", provider)
            .append("verifier", verifier).append("expiresAt", expiresAt));

        String authorizeUrl;
        if ("github".equals(provider)) {
            authorizeUrl = "https://github.com/login/oauth/authorize?" + form(Map.of(
                "client_id", config.clientId(), "redirect_uri", callbackUri,
                "scope", "read:user user:email", "state", state,
                "code_challenge", challenge, "code_challenge_method", "S256"));
        } else {
            authorizeUrl = "https://discord.com/oauth2/authorize?" + form(Map.of(
                "client_id", config.clientId(), "redirect_uri", callbackUri,
                "response_type", "code", "scope", "identify email", "state", state,
                "code_challenge", challenge, "code_challenge_method", "S256"));
        }
        return new StartResult(authorizeUrl, state, expiresAt);
    }

    public AuthService.Login callback(String providerName, String code, String state,
                                      String cookieState, String providerError, String callbackUri) {
        String provider = normalizeProvider(providerName);
        ProviderConfig config = providers.get(provider);
        if (config == null || config.clientId().isBlank() || config.clientSecret().isBlank())
            throw new OAuthException("disabled");
        if (state == null || !state.matches("[A-Za-z0-9_-]{40,64}")
            || cookieState == null || !constantTimeEquals(state, cookieState))
            throw new OAuthException("invalid_state");
        Document saved = states.consume(hashState(state), new Date());
        if (saved == null || !provider.equals(saved.getString("provider"))
            || saved.getString("verifier") == null || saved.getString("verifier").isBlank())
            throw new OAuthException("invalid_state");
        if (providerError != null && !providerError.isBlank()) throw new OAuthException("cancelled");
        if (code == null || code.isBlank() || code.length() > 4096) throw new OAuthException("failed");

        String accessToken = exchangeCode(provider, config, code, saved.getString("verifier"), callbackUri);
        Identity identity = fetchIdentity(provider, accessToken);
        if (identity.email() == null || identity.email().isBlank()) throw new OAuthException("no_verified_email");
        Document account = resolveAccount(provider, identity);
        if (account == null || "SUSPENDED".equals(account.getString("status"))) throw new OAuthException("failed");
        AuthService.Login login = loginIssuer.create(account);
        if (login == null || login.user() == null || login.sessionToken() == null || login.sessionToken().isBlank())
            throw new OAuthException("failed");
        return login;
    }

    private String exchangeCode(String provider, ProviderConfig config, String code,
                                String verifier, String callbackUri) {
        Map<String, String> fields = new LinkedHashMap<>();
        fields.put("client_id", config.clientId());
        fields.put("client_secret", config.clientSecret());
        fields.put("code", code);
        fields.put("redirect_uri", callbackUri);
        fields.put("code_verifier", verifier);
        if ("discord".equals(provider)) fields.put("grant_type", "authorization_code");
        try {
            HttpResult response = http.send("POST", URI.create("github".equals(provider)
                    ? "https://github.com/login/oauth/access_token" : "https://discord.com/api/oauth2/token"),
                Map.of("Accept", "application/json", "Content-Type", "application/x-www-form-urlencoded"),
                form(fields), Duration.ofSeconds(8));
            if (response.statusCode() != 200 || response.body() == null || response.body().length() > 65536) throw new OAuthException("failed");
            String token = JSON.readTree(response.body()).path("access_token").asText("");
            if (token.isBlank() || token.length() > 8192) throw new OAuthException("failed");
            return token;
        } catch (OAuthException error) {
            throw error;
        } catch (Exception error) {
            throw new OAuthException("failed");
        }
    }

    private Identity fetchIdentity(String provider, String accessToken) {
        try {
            Map<String, String> headers = new LinkedHashMap<>();
            headers.put("Authorization", "Bearer " + accessToken);
            headers.put("Accept", "application/json");
            headers.put("User-Agent", "Primesupa");
            if ("github".equals(provider)) headers.put("X-GitHub-Api-Version", "2022-11-28");
            String profileUrl = "github".equals(provider)
                ? "https://api.github.com/user" : "https://discord.com/api/users/@me";
            HttpResult profileResponse = http.send("GET", URI.create(profileUrl), headers, "", Duration.ofSeconds(8));
            if (profileResponse.statusCode() != 200 || profileResponse.body() == null || profileResponse.body().length() > 65536) throw new OAuthException("failed");
            JsonNode profile = JSON.readTree(profileResponse.body());
            String id = profile.path("id").asText("");
            if (id.isBlank() || id.length() > 128) throw new OAuthException("failed");
            String email;
            String name;
            if ("github".equals(provider)) {
                HttpResult emailResponse = http.send("GET", URI.create("https://api.github.com/user/emails"),
                    headers, "", Duration.ofSeconds(8));
                if (emailResponse.statusCode() != 200 || emailResponse.body() == null || emailResponse.body().length() > 65536) throw new OAuthException("no_verified_email");
                JsonNode emailList = JSON.readTree(emailResponse.body());
                email = "";
                if (emailList.isArray()) {
                    for (JsonNode candidate : emailList) {
                        if (candidate.path("primary").asBoolean(false)
                            && candidate.path("verified").asBoolean(false)) {
                            email = candidate.path("email").asText("");
                            if (!email.isBlank()) break;
                        }
                    }
                }
                name = profile.path("name").asText("");
                if (name.isBlank()) name = profile.path("login").asText("");
            } else {
                email = profile.path("verified").asBoolean(false) ? profile.path("email").asText("") : "";
                name = profile.path("global_name").asText("");
                if (name.isBlank()) name = profile.path("username").asText("");
            }
            if (email.isBlank()) throw new OAuthException("no_verified_email");
            return new Identity(id, AuthService.normalizeEmail(email), AuthService.cleanName(name, email));
        } catch (OAuthException error) {
            throw error;
        } catch (Exception error) {
            throw new OAuthException("failed");
        }
    }

    private Document resolveAccount(String provider, Identity identity) {
        Document account = accounts.findByProvider(provider, identity.id());
        if (account != null) return account;
        Document byEmail = accounts.findByEmail(identity.email());
        if (byEmail != null && "SUSPENDED".equals(byEmail.getString("status"))) throw new OAuthException("failed");
        if (byEmail == null) {
            Document created = new Document("_id", java.util.UUID.randomUUID().toString())
                .append("email", identity.email()).append("displayName", identity.displayName())
                .append("emailVerified", true).append("role", "USER")
                .append(providerField(provider), identity.id())
                .append("createdAt", new Date()).append("updatedAt", new Date())
                .append("authProviders", List.of(provider));
            try {
                return accounts.createProviderUser(created);
            } catch (RuntimeException duplicate) {
                account = accounts.findByProvider(provider, identity.id());
                if (account == null) throw new OAuthException("failed");
                return account;
            }
        }
        try {
            if (Boolean.TRUE.equals(byEmail.getBoolean("emailVerified", false))) {
                account = accounts.linkVerifiedProvider(byEmail.getString("_id"), identity.email(), provider,
                    identity.id(), identity.displayName());
            } else {
                account = accounts.secureLinkUnverifiedProvider(byEmail.getString("_id"), identity.email(), provider,
                    identity.id(), identity.displayName());
            }
        } catch (RuntimeException duplicate) {
            account = accounts.findByProvider(provider, identity.id());
        }
        if (account == null) throw new OAuthException("failed");
        return account;
    }

    private static void enforceStartLimit(String ip) {
        String key = ip == null || ip.isBlank() ? "unknown" : ip;
        long now = System.currentTimeMillis();
        START_WINDOWS.compute(key, (ignored, previous) -> {
            if (previous == null || now - previous.startedAt() >= RATE_WINDOW_MILLIS)
                return new RateWindow(now, 1);
            if (previous.count() >= RATE_LIMIT) throw new OAuthException("rate_limited");
            return new RateWindow(previous.startedAt(), previous.count() + 1);
        });
        if (START_WINDOWS.size() > 10_000)
            START_WINDOWS.entrySet().removeIf(entry -> now - entry.getValue().startedAt() >= RATE_WINDOW_MILLIS);
    }

    private static String normalizeProvider(String provider) {
        return provider == null ? "" : provider.strip().toLowerCase(java.util.Locale.ROOT);
    }

    private static String providerField(String provider) {
        return switch (provider) {
            case "github" -> "githubId";
            case "discord" -> "discordId";
            default -> throw new OAuthException("disabled");
        };
    }

    private static String value(Map<String, String> env, String key) {
        String value = env.get(key);
        return value == null ? "" : value.strip();
    }

    private static String form(Map<String, String> fields) {
        StringBuilder result = new StringBuilder();
        fields.forEach((key, value) -> {
            if (result.length() > 0) result.append('&');
            result.append(URLEncoder.encode(key, StandardCharsets.UTF_8)).append('=')
                .append(URLEncoder.encode(value, StandardCharsets.UTF_8));
        });
        return result.toString();
    }

    private static String hashState(String state) { return base64Url(sha256Bytes(state)); }
    private static byte[] sha256Bytes(String value) {
        try { return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)); }
        catch (Exception error) { throw new IllegalStateException(error); }
    }
    private static String base64Url(byte[] value) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value);
    }
    private static boolean constantTimeEquals(String left, String right) {
        return MessageDigest.isEqual(left.getBytes(StandardCharsets.UTF_8), right.getBytes(StandardCharsets.UTF_8));
    }

    public static HttpTransport jdkHttpTransport() {
        return (method, uri, headers, body, timeout) -> {
            HttpRequest.Builder request = HttpRequest.newBuilder(uri).timeout(timeout);
            headers.forEach(request::header);
            if ("POST".equals(method)) request.POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8));
            else request.GET();
            HttpResponse<String> response = HTTP.send(request.build(),
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return new HttpResult(response.statusCode(), response.body());
        };
    }

    public static final class OAuthException extends RuntimeException {
        private final String code;
        OAuthException(String code) {
            super("OAuth sign-in could not be completed.");
            this.code = code;
        }
        public String code() { return code; }
    }
}
