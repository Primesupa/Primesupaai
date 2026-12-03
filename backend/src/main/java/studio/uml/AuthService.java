package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.bson.Document;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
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
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public final class AuthService {
    private static final int ITERATIONS = 600_000;
    private static final int KEY_BITS = 256;
    private static final long SESSION_MILLIS = Duration.ofDays(30).toMillis();
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final SecureRandom RANDOM = new SecureRandom();

    public record User(String id, String email, String displayName, String picture, boolean emailVerified) {}
    public record Login(User user, String sessionToken) {}
    private record AttemptWindow(long startedAt, int count) {}

    private final MongoDatabaseService database;
    private final String googleClientId;
    private final String turnstileSecret;
    private final String turnstileSiteKey;
    private final String turnstileHostname;
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NEVER).build();
    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    public AuthService(MongoDatabaseService database, String googleClientId,
                       String turnstileSiteKey, String turnstileSecret, String turnstileHostname) {
        this.database = database;
        this.googleClientId = safe(googleClientId);
        this.turnstileSiteKey = safe(turnstileSiteKey);
        this.turnstileSecret = safe(turnstileSecret);
        this.turnstileHostname = safe(turnstileHostname).toLowerCase(Locale.ROOT);
    }

    public boolean googleConfigured() { return !googleClientId.isBlank(); }
    public String googleClientId() { return googleClientId; }
    public boolean turnstileConfigured() { return !turnstileSecret.isBlank() && !turnstileSiteKey.isBlank(); }
    private boolean turnstilePartiallyConfigured() {
        return !turnstileSecret.isBlank() || !turnstileSiteKey.isBlank();
    }
    public String turnstileSiteKey() { return turnstileConfigured() ? turnstileSiteKey : ""; }

    public Login register(String emailInput, String password, String name, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha, "auth");
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        validatePassword(password);
        if (database.findUserByEmail(email) != null) throw new AuthException("An account with this email already exists.");
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        byte[] hash = derive(password.toCharArray(), salt, ITERATIONS);
        String id = java.util.UUID.randomUUID().toString();
        String displayName = cleanName(name, email);
        database.createUser(new Document("_id", id).append("email", email)
            .append("displayName", displayName).append("emailVerified", false)
            .append("passwordSalt", Base64.getEncoder().encodeToString(salt))
            .append("passwordHash", Base64.getEncoder().encodeToString(hash))
            .append("passwordIterations", ITERATIONS).append("createdAt", new Date())
            .append("updatedAt", new Date()).append("authProviders", List.of("password")));
        return createLogin(user(database.findUserById(id)));
    }

    public Login login(String emailInput, String password, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha, "auth");
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        Document found = database.findUserByEmail(email);
        if (found == null || !found.containsKey("passwordHash") || !verifyPassword(password, found)) {
            throw new AuthException("Email or password is incorrect.");
        }
        return createLogin(user(found));
    }

    public Login googleLogin(String idToken, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha, "auth");
        if (!googleConfigured()) throw new AuthException("Google sign-in is not configured yet.");
        if (idToken == null || idToken.length() > 12000) throw new AuthException("Google sign-in could not be verified.");
        GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
            new NetHttpTransport(), GsonFactory.getDefaultInstance())
            .setAudience(List.of(googleClientId)).build();
        GoogleIdToken token = verifier.verify(idToken);
        if (token == null) throw new AuthException("Google sign-in could not be verified.");
        GoogleIdToken.Payload payload = token.getPayload();
        String sub = payload.getSubject();
        String email = normalizeEmail(payload.getEmail());
        enforceRateLimit("google:" + sha256(sub));
        if (sub == null || sub.isBlank() || !Boolean.TRUE.equals(payload.getEmailVerified())) {
            throw new AuthException("Google must confirm this email address before sign-in.");
        }
        Document account = database.findUserByGoogleSub(sub);
        String displayName = cleanName((String) payload.get("name"), email);
        String picture = safe((String) payload.get("picture"));
        if (account == null) {
            account = database.findUserByEmail(email);
            if (account != null) {
                database.linkGoogleIdentity(account.getString("_id"), sub, displayName, picture);
                account = database.findUserById(account.getString("_id"));
            } else {
                String id = java.util.UUID.randomUUID().toString();
                database.createUser(new Document("_id", id).append("email", email)
                    .append("displayName", displayName).append("picture", picture)
                    .append("emailVerified", true).append("googleSub", sub)
                    .append("createdAt", new Date()).append("updatedAt", new Date())
                    .append("authProviders", List.of("google")));
                account = database.findUserById(id);
            }
        }
        return createLogin(user(account));
    }

    public User authenticate(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) return null;
        Document session = database.findActiveSession(sha256(rawToken));
        if (session == null) return null;
        Document account = database.findUserById(session.getString("ownerId"));
        return account == null ? null : user(account);
    }

    public void logout(String rawToken) {
        if (rawToken != null && !rawToken.isBlank() && rawToken.length() <= 256) {
            database.deleteSession(sha256(rawToken));
        }
    }

    private Login createLogin(User user) {
        byte[] token = new byte[32];
        RANDOM.nextBytes(token);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(token);
        database.createSession(user.id(), sha256(raw), new Date(System.currentTimeMillis() + SESSION_MILLIS));
        return new Login(user, raw);
    }

    private void validateCaptcha(String token, String action) throws Exception {
        if (!turnstileConfigured()) {
            if (turnstilePartiallyConfigured()) {
                throw new AuthException("Security verification is not fully configured. Please try again later.");
            }
            return; // rate limiting remains active until production keys are installed.
        }
        if (token == null || token.isBlank() || token.length() > 2048) {
            throw new AuthException("Please complete the security check and try again.");
        }
        String body = "secret=" + enc(turnstileSecret) + "&response=" + enc(token);
        HttpRequest request = HttpRequest.newBuilder()
            .uri(java.net.URI.create("https://challenges.cloudflare.com/turnstile/v0/siteverify"))
            .timeout(Duration.ofSeconds(8))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) throw new AuthException("Security verification is temporarily unavailable.");
        JsonNode result = JSON.readTree(response.body());
        if (!result.path("success").asBoolean(false)) {
            throw new AuthException("Security check failed. Please try again.");
        }
        String receivedHost = result.path("hostname").asText("").toLowerCase(Locale.ROOT);
        if (!turnstileHostname.isBlank() && !turnstileHostname.equals(receivedHost)) {
            throw new AuthException("Security check failed. Please try again.");
        }
        String receivedAction = result.path("action").asText("");
        if (!receivedAction.isBlank() && !action.equals(receivedAction)) {
            throw new AuthException("Security check failed. Please try again.");
        }
    }

    void enforceRateLimit(String ip) {
        String key = ip == null || ip.isBlank() ? "unknown" : ip;
        long now = System.currentTimeMillis();
        attempts.compute(key, (k, old) -> {
            if (old == null || now - old.startedAt() > 15 * 60_000L) return new AttemptWindow(now, 1);
            if (old.count() >= 12) throw new RateLimitException();
            return new AttemptWindow(old.startedAt(), old.count() + 1);
        });
        if (attempts.size() > 10_000) attempts.entrySet().removeIf(e -> now - e.getValue().startedAt() > 15 * 60_000L);
    }

    private static boolean verifyPassword(String password, Document user) throws Exception {
        if (password == null || password.length() > 128) return false;
        byte[] salt = Base64.getDecoder().decode(user.getString("passwordSalt"));
        byte[] expected = Base64.getDecoder().decode(user.getString("passwordHash"));
        int iterations = user.getInteger("passwordIterations", ITERATIONS);
        byte[] actual = derive(password.toCharArray(), salt, iterations);
        return MessageDigest.isEqual(expected, actual);
    }

    private static byte[] derive(char[] password, byte[] salt, int iterations) throws Exception {
        PBEKeySpec spec = new PBEKeySpec(password, salt, iterations, KEY_BITS);
        try { return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded(); }
        finally { spec.clearPassword(); java.util.Arrays.fill(password, '\0'); }
    }

    static void validatePassword(String password) {
        if (password == null || password.length() < 12 || password.length() > 128) {
            throw new AuthException("Use a password between 12 and 128 characters.");
        }
    }

    static String normalizeEmail(String value) {
        String email = safe(value).toLowerCase(Locale.ROOT);
        if (email.length() > 254 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new AuthException("Enter a valid email address.");
        }
        return email;
    }

    static String cleanName(String value, String email) {
        String name = safe(value).replaceAll("[\\p{Cntrl}<>]", "").strip();
        if (name.length() > 80) name = name.substring(0, 80);
        return name.isBlank() ? email.substring(0, email.indexOf('@')) : name;
    }

    private static String safe(String value) { return value == null ? "" : value.strip(); }
    private static String enc(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
    private static String sha256(String value) {
        try { return Base64.getUrlEncoder().withoutPadding().encodeToString(
            MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException(e); }
    }
    private static User user(Document d) {
        return new User(d.getString("_id"), d.getString("email"), d.getString("displayName"),
            d.getString("picture"), d.getBoolean("emailVerified", false));
    }

    public static class AuthException extends RuntimeException {
        public AuthException(String message) { super(message); }
    }
    public static final class RateLimitException extends AuthException {
        public RateLimitException() { super("Too many attempts. Please wait a few minutes and try again."); }
    }
}
