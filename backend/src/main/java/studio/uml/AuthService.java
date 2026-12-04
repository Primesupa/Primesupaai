package studio.uml;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.bson.Document;
import org.altcha.altcha.v2.Altcha;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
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
    private static final SecureRandom RANDOM = new SecureRandom();

    public record User(String id, String email, String displayName, String picture, boolean emailVerified) {}
    public record Login(User user, String sessionToken) {}
    private record AttemptWindow(long startedAt, int count) {}

    private final MongoDatabaseService database;
    private static final long CAPTCHA_TTL_MILLIS = Duration.ofMinutes(5).toMillis();
    private static final int MAX_PENDING_CAPTCHAS = 5_000;
    private final String googleClientId;
    private final String captchaSecret;
    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();
    private final Map<String, Long> pendingCaptchaChallenges = new ConcurrentHashMap<>();

    public AuthService(MongoDatabaseService database, String googleClientId) {
        this.database = database;
        this.googleClientId = safe(googleClientId);
        byte[] secret = new byte[32];
        RANDOM.nextBytes(secret);
        this.captchaSecret = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
    }
    public boolean googleConfigured() { return !googleClientId.isBlank(); }
    public String googleClientId() { return googleClientId; }
    public boolean captchaEnabled() { return true; }
    public String createCaptchaChallenge() throws Exception {
        long now = System.currentTimeMillis();
        pendingCaptchaChallenges.entrySet().removeIf(entry -> entry.getValue() < now);
        if (pendingCaptchaChallenges.size() >= MAX_PENDING_CAPTCHAS) throw new RateLimitException();
        Altcha.Challenge challenge = Altcha.createChallenge(new Altcha.CreateChallengeOptions()
            .algorithm("PBKDF2/SHA-256").cost(5_000).hmacSignatureSecret(captchaSecret)
            .expiresInSeconds(300).data(Map.of("action", "auth")));
        pendingCaptchaChallenges.put(challenge.signature(), now + CAPTCHA_TTL_MILLIS);
        return challenge.toJson();
    }

    public Login register(String emailInput, String password, String name, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha);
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
        validateCaptcha(captcha);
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
        validateCaptcha(captcha);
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

    public User updateProfile(String userId, String requestedName, String picture) {
        if (requestedName == null || requestedName.isBlank())
            throw new AuthException("Enter a display name.");
        String displayName = cleanName(requestedName, "user@example.com");
        if (displayName.length() < 2) throw new AuthException("Your display name must contain at least two characters.");
        String safePicture = null;
        if (picture != null && !picture.isBlank()) {
            if (picture.length() > 220_000 || !picture.matches("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$"))
                throw new AuthException("Choose a PNG, JPG or WebP profile picture smaller than 150 KB.");
            safePicture = picture;
        }
        database.updateProfile(userId, displayName, safePicture);
        return user(database.findUserById(userId));
    }

    public User updateDisplayName(String userId, String requestedName) {
        return updateProfile(userId, requestedName, null);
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

    void validateCaptcha(String payload) {
        if (payload == null || payload.isBlank() || payload.length() > 20_000)
            throw new AuthException("Please complete the security check and try again.");
        try {
            Altcha.Payload parsed = Altcha.parsePayload(payload);
            Altcha.Challenge challenge = parsed.challenge();
            if (challenge == null || challenge.signature() == null || challenge.parameters() == null
                || challenge.parameters().data() == null
                || !"auth".equals(challenge.parameters().data().get("action")))
                throw new AuthException("Security check failed. Please try again.");
            Long issuedUntil = pendingCaptchaChallenges.remove(challenge.signature());
            if (issuedUntil == null || issuedUntil < System.currentTimeMillis())
                throw new AuthException("Security check expired. Please verify again.");
            Altcha.VerifySolutionResult result = Altcha.verifySolution(payload, captchaSecret, Altcha.kdf("PBKDF2/SHA-256"));
            if (!result.verified()) throw new AuthException("Security check failed. Please try again.");
        } catch (AuthException error) { throw error; }
        catch (Exception error) { throw new AuthException("Security check failed. Please verify again."); }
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
