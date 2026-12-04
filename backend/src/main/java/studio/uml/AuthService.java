package studio.uml;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.bson.Document;
import org.altcha.altcha.v2.Altcha;

import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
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
    private static final long OTP_TTL_MILLIS = Duration.ofMinutes(10).toMillis();
    private static final long OTP_RESEND_MILLIS = Duration.ofSeconds(60).toMillis();
    private static final int OTP_MAX_ATTEMPTS = 5;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Map<String, GoogleIdTokenVerifier> GOOGLE_VERIFIERS = new ConcurrentHashMap<>();

    public record User(String id, String email, String displayName, String picture, boolean emailVerified) {}
    public record Login(User user, String sessionToken) {}
    private record AttemptWindow(long startedAt, int count) {}

    private final MongoDatabaseService database;
    private final EmailService emailService;
    private final String otpSecret;
    private final String googleClientId;
    private final String captchaSecret;
    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    public AuthService(MongoDatabaseService database, String googleClientId) {
        this(database, googleClientId, EmailService.disabled(), "");
    }

    public AuthService(MongoDatabaseService database, String googleClientId,
                       EmailService emailService, String otpSecret) {
        this.database = database;
        this.googleClientId = safe(googleClientId);
        this.emailService = emailService == null ? EmailService.disabled() : emailService;
        this.otpSecret = safe(otpSecret);
        this.captchaSecret = this.otpSecret.isBlank() ? "" : sha256("primesupa-altcha-v1:" + this.otpSecret);
    }

    public boolean googleConfigured() { return !googleClientId.isBlank(); }
    public String googleClientId() { return googleClientId; }
    public boolean captchaEnabled() { return !captchaSecret.isBlank(); }
    public boolean emailVerificationConfigured() { return emailService.isConfigured() && !otpSecret.isBlank(); }

    public String createCaptchaChallenge() throws Exception {
        if (!captchaEnabled()) throw new IllegalStateException("A stable application secret is required for security verification.");
        Altcha.Challenge challenge = Altcha.createChallenge(new Altcha.CreateChallengeOptions()
            .algorithm("PBKDF2/SHA-256").cost(5_000).hmacSignatureSecret(captchaSecret)
            .expiresInSeconds(300).data(Map.of("action", "auth")));
        if (database.isConfigured() && database.isSchemaReady())
            database.saveCaptchaChallenge(challenge.signature(),
                new Date(System.currentTimeMillis() + Duration.ofMinutes(5).toMillis()));
        return challenge.toJson();
    }

    public void register(String emailInput, String password, String name, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha);
        requireEmailDelivery();
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        validatePassword(password);
        String displayName = safe(name).replaceAll("[\\p{Cntrl}<>]", "").strip();
        if (displayName.length() < 2)
            throw new AuthException("Enter a display name with at least two characters.");
        if (displayName.length() > 80) displayName = displayName.substring(0, 80);
        if (database.findUserByEmail(email) != null)
            throw new AuthException("An account with this email already exists.");
        Document existingPending = database.findPendingRegistration(email);
        if (existingPending != null && (existingPending.getDate("expiresAt") == null
            || !existingPending.getDate("expiresAt").after(new Date()))) {
            database.deletePendingRegistration(email);
            existingPending = null;
        }
        if (existingPending == null) {
            byte[] salt = new byte[16];
            RANDOM.nextBytes(salt);
            byte[] hash = derive(password.toCharArray(), salt, ITERATIONS);
            database.savePendingRegistration(new Document("_id", email).append("email", email)
                .append("displayName", displayName)
                .append("passwordSalt", Base64.getEncoder().encodeToString(salt))
                .append("passwordHash", Base64.getEncoder().encodeToString(hash))
                .append("passwordIterations", ITERATIONS).append("createdAt", new Date())
                .append("expiresAt", new Date(System.currentTimeMillis() + Duration.ofMinutes(30).toMillis())));
        }
        try {
            sendCode(email, "verify", existingPending == null ? displayName
                : existingPending.getString("displayName"));
        } catch (Exception error) {
            if (existingPending == null) database.deletePendingRegistration(email);
            throw new AuthException("We couldn't send your verification email. Please try again shortly.");
        }
    }

    public Login verifyEmail(String emailInput, String code, String ip) {
        enforceRateLimit(ip);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        Document challenge = checkedChallenge(email, "verify", code);
        Document pending = database.findPendingRegistration(email);
        User verified;
        if (pending != null && pending.getDate("expiresAt") != null
            && pending.getDate("expiresAt").after(new Date())) {
            String id = java.util.UUID.randomUUID().toString();
            Document account = new Document("_id", id).append("email", email)
                .append("displayName", pending.getString("displayName"))
                .append("emailVerified", true)
                .append("passwordSalt", pending.getString("passwordSalt"))
                .append("passwordHash", pending.getString("passwordHash"))
                .append("passwordIterations", pending.getInteger("passwordIterations", ITERATIONS))
                .append("createdAt", new Date()).append("updatedAt", new Date())
                .append("authProviders", List.of("password"));
            try {
                database.createUser(account);
            } catch (com.mongodb.MongoException duplicate) {
                if (database.findUserByEmail(email) == null) throw duplicate;
                throw new AuthException("An account with this email already exists.");
            }
            database.deletePendingRegistration(email);
            verified = user(database.findUserById(id));
        } else {
            Document account = database.findUserByEmail(email);
            if (account == null || Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
                || !account.containsKey("passwordHash"))
                throw new AuthException("This verification request has expired. Please create a new account.");
            database.markEmailVerified(account.getString("_id"));
            verified = user(database.findUserById(account.getString("_id")));
        }
        database.deleteEmailChallenge(email, "verify");
        return createLogin(verified);
    }

    public void resendVerification(String emailInput, String ip) {
        enforceRateLimit(ip);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        requireEmailDelivery();
        Document pending = database.findPendingRegistration(email);
        if (pending != null && (pending.getDate("expiresAt") == null
            || !pending.getDate("expiresAt").after(new Date()))) {
            database.deletePendingRegistration(email);
            pending = null;
        }
        Document account = pending == null ? database.findUserByEmail(email) : null;
        if (pending == null && (account == null || Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
            || !account.containsKey("passwordHash"))) return;
        try {
            sendCode(email, "verify", pending != null ? pending.getString("displayName")
                : account.getString("displayName"));
        } catch (RateLimitException ignored) {
            // Keep the response indistinguishable for unknown and already-throttled addresses.
        } catch (Exception ignored) {
            // Do not expose whether an address exists or whether its mailbox rejected delivery.
        }
    }

    public void requestPasswordReset(String emailInput, String ip) {
        enforceRateLimit(ip);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        requireEmailDelivery();
        Document account = database.findUserByEmail(email);
        if (account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
            || !account.containsKey("passwordHash")) return;
        try {
            sendCode(email, "reset", account.getString("displayName"));
        } catch (Exception ignored) {
            // Password-reset requests always return the same public response to prevent enumeration.
        }
    }

    public void resetPassword(String emailInput, String code, String newPassword, String ip) {
        enforceRateLimit(ip);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        validatePassword(newPassword);
        checkedChallenge(email, "reset", code);
        Document account = database.findUserByEmail(email);
        if (account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
            || !account.containsKey("passwordHash"))
            throw new AuthException("This recovery request is no longer valid. Request a new code.");
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        try {
            byte[] hash = derive(newPassword.toCharArray(), salt, ITERATIONS);
            database.updatePassword(account.getString("_id"),
                Base64.getEncoder().encodeToString(salt), Base64.getEncoder().encodeToString(hash), ITERATIONS);
            database.deleteEmailChallenge(email, "reset");
        } catch (Exception error) {
            if (error instanceof AuthException authError) throw authError;
            throw new AuthException("Your password could not be updated. Please try again.");
        }
    }

    private void requireEmailDelivery() {
        if (!emailVerificationConfigured())
            throw new AuthException("Email verification is not configured. Please contact the administrator.");
    }

    private void sendCode(String email, String purpose, String displayName) throws Exception {
        Document previous = database.findEmailChallenge(email, purpose);
        long now = System.currentTimeMillis();
        if (previous != null && previous.getDate("createdAt") != null
            && now - previous.getDate("createdAt").getTime() < OTP_RESEND_MILLIS)
            throw new RateLimitException("Please wait one minute before requesting another code.");
        String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1_000_000));
        Document challenge = new Document("_id", email + ":" + purpose).append("email", email)
            .append("purpose", purpose).append("codeHash", otpDigest(otpSecret, email, purpose, code))
            .append("attempts", 0).append("createdAt", new Date(now))
            .append("expiresAt", new Date(now + OTP_TTL_MILLIS));
        database.saveEmailChallenge(challenge);
        try {
            if ("reset".equals(purpose)) emailService.sendPasswordResetCode(email, displayName, code);
            else emailService.sendVerificationCode(email, displayName, code);
        } catch (Exception error) {
            database.deleteEmailChallenge(email, purpose);
            throw error;
        }
    }

    private Document checkedChallenge(String email, String purpose, String code) {
        Document challenge = database.findEmailChallenge(email, purpose);
        if (challenge == null || challenge.getDate("expiresAt") == null
            || !challenge.getDate("expiresAt").after(new Date())) {
            database.deleteEmailChallenge(email, purpose);
            throw new AuthException("That code has expired. Request a new one.");
        }
        int attempts = database.incrementEmailChallengeAttempts(email, purpose);
        if (attempts > OTP_MAX_ATTEMPTS) {
            database.deleteEmailChallenge(email, purpose);
            throw new AuthException("Too many incorrect codes. Request a new one.");
        }
        String supplied = code == null ? "" : code.strip();
        String storedHash = challenge.getString("codeHash");
        String suppliedHash = otpDigest(otpSecret, email, purpose, supplied);
        if (!supplied.matches("\\d{6}") || !MessageDigest.isEqual(
            storedHash.getBytes(StandardCharsets.UTF_8), suppliedHash.getBytes(StandardCharsets.UTF_8))) {
            throw new AuthException("The verification code is incorrect.");
        }
        if (!database.consumeEmailChallenge(email, purpose, storedHash))
            throw new AuthException("That code has already been used. Request a new one.");
        return challenge;
    }

    static String otpDigest(String secret, String email, String purpose, String code) {
        try {
            byte[] key = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] digest = mac.doFinal((email + ":" + purpose + ":" + code).getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (Exception error) { throw new IllegalStateException("Could not protect verification code."); }
    }

    public Login login(String emailInput, String password, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        Document found = database.findUserByEmail(email);
        if (found == null || !found.containsKey("passwordHash") || !verifyPassword(password, found))
            throw new AuthException("Email or password is incorrect.");
        if (!Boolean.TRUE.equals(found.getBoolean("emailVerified", false)))
            throw new AuthException("Please verify your email before signing in. Use the resend verification option.");
        return createLogin(user(found));
    }

    public Login googleLogin(String idToken, String captcha, String ip) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha);
        if (!googleConfigured()) throw new AuthException("Google sign-in is not configured yet.");
        if (idToken == null || idToken.length() > 12000) throw new AuthException("Google sign-in could not be verified.");
        GoogleIdTokenVerifier verifier = GOOGLE_VERIFIERS.computeIfAbsent(googleClientId, id ->
            new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(List.of(id)).build());
        GoogleIdToken token = verifier.verify(idToken);
        if (token == null) throw new AuthException("Google sign-in could not be verified.");
        GoogleIdToken.Payload payload = token.getPayload();
        String sub = payload.getSubject();
        String email = normalizeEmail(payload.getEmail());
        enforceRateLimit("google:" + sha256(sub));
        if (sub == null || sub.isBlank() || !Boolean.TRUE.equals(payload.getEmailVerified()))
            throw new AuthException("Google must confirm this email address before sign-in.");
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
        if (requestedName == null || requestedName.isBlank()) throw new AuthException("Enter a display name.");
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

    public User updateDisplayName(String userId, String requestedName) { return updateProfile(userId, requestedName, null); }

    public User authenticate(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) return null;
        Document session = database.findActiveSession(sha256(rawToken));
        if (session == null) return null;
        Document account = database.findUserById(session.getString("ownerId"));
        return account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false)) ? null : user(account);
    }

    public void logout(String rawToken) {
        if (rawToken != null && !rawToken.isBlank() && rawToken.length() <= 256) database.deleteSession(sha256(rawToken));
    }

    private Login createLogin(User user) {
        byte[] token = new byte[32]; RANDOM.nextBytes(token);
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
                || challenge.parameters().data() == null || !"auth".equals(challenge.parameters().data().get("action")))
                throw new AuthException("Security check failed. Please try again.");
            if (!captchaEnabled()) throw new AuthException("Security verification is unavailable. Please try again later.");
            Altcha.VerifySolutionResult result = Altcha.verifySolution(payload, captchaSecret, Altcha.kdf("PBKDF2/SHA-256"));
            if (!result.verified()) throw new AuthException("Security check failed. Please try again.");
            if (!database.isConfigured() || !database.isSchemaReady()
                || !database.consumeCaptchaChallenge(challenge.signature()))
                throw new AuthException("This security check has already been used or has expired. Please verify again.");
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
        if (password == null || password.length() < 12 || password.length() > 128)
            throw new AuthException("Use a password between 12 and 128 characters.");
    }

    static String normalizeEmail(String value) {
        String email = safe(value).toLowerCase(Locale.ROOT);
        if (email.length() > 254 || !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))
            throw new AuthException("Enter a valid email address.");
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
        public RateLimitException(String message) { super(message); }
    }
}
