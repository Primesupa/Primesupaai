package studio.uml;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.bson.Document;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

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
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient TURNSTILE_HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(3)).build();
    private static final HttpClient GOOGLE_HTTP = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(5)).build();
    private static final String TURNSTILE_SITEVERIFY =
        "https://challenges.cloudflare.com/turnstile/v0/siteverify";
    private static final String TEST_PASS_SITEKEY = "1x00000000000000000000AA";
    private static final String TEST_PASS_SECRET = "1x0000000000000000000000000000000AA";
    private static final String TEST_FAIL_SITEKEY = "2x00000000000000000000AB";
    private static final String TEST_FAIL_SECRET = "2x0000000000000000000000000000000AA";
    private static final Map<String, GoogleIdTokenVerifier> GOOGLE_VERIFIERS = new ConcurrentHashMap<>();
    private static final String OWNER_EMAIL = normalizeEmail(System.getenv().getOrDefault("PRIMESUPA_OWNER_EMAIL", "youbs4reall@gmail.com"));
    static final String TERMS_VERSION = "2026-12-17-revision-1";
    static final String PRIVACY_VERSION = "2026-12-17-revision-1";

    static void validateRegistrationConsent(boolean termsAccepted, boolean privacyAccepted,
                                             String termsVersion, String privacyVersion) {
        if (!termsAccepted || !privacyAccepted || !TERMS_VERSION.equals(termsVersion)
            || !PRIVACY_VERSION.equals(privacyVersion))
            throw new AuthException("Please read and accept the current Terms of Service and Privacy Policy before creating an account.");
    }

    public record User(String id, String email, String displayName, String picture, boolean emailVerified, String role, String status) {
        public User(String id, String email, String displayName, String picture, boolean emailVerified) {
            this(id, email, displayName, picture, emailVerified, "USER", "ACTIVE");
        }
        public User(String id, String email, String displayName, String picture, boolean emailVerified, String role) {
            this(id, email, displayName, picture, emailVerified, role, "ACTIVE");
        }
        public boolean hasRole(String expected) { return expected != null && expected.equals(role); }
    }
    public record Login(User user, String sessionToken) {}
    private record AttemptWindow(long startedAt, int count) {}

    private final MongoDatabaseService database;
    private final EmailService emailService;
    private final String otpSecret;
    private final String googleClientId;
    private final String googleClientSecret;
    private final String turnstileSiteKey;
    private final String turnstileSecret;
    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    public AuthService(MongoDatabaseService database, String googleClientId) {
        this(database, googleClientId, EmailService.disabled(), "",
            System.getenv().getOrDefault("TURNSTILE_SITE_KEY", ""),
            System.getenv().getOrDefault("TURNSTILE_SECRET_KEY", ""));
    }

    public AuthService(MongoDatabaseService database, String googleClientId,
                       EmailService emailService, String otpSecret) {
        this(database, googleClientId, emailService, otpSecret,
            System.getenv().getOrDefault("TURNSTILE_SITE_KEY", ""),
            System.getenv().getOrDefault("TURNSTILE_SECRET_KEY", ""));
    }

    public AuthService(MongoDatabaseService database, String googleClientId,
                       EmailService emailService, String otpSecret,
                       String turnstileSiteKey, String turnstileSecret) {
        this(database, googleClientId, emailService, otpSecret, turnstileSiteKey, turnstileSecret,
            System.getenv().getOrDefault("GOOGLE_CLIENT_SECRET", ""));
    }

    public AuthService(MongoDatabaseService database, String googleClientId,
                       EmailService emailService, String otpSecret,
                       String turnstileSiteKey, String turnstileSecret, String googleClientSecret) {
        this.database = database;
        this.googleClientId = safe(googleClientId);
        this.googleClientSecret = safe(googleClientSecret);
        this.emailService = emailService == null ? EmailService.disabled() : emailService;
        this.otpSecret = safe(otpSecret);
        this.turnstileSiteKey = safe(turnstileSiteKey);
        this.turnstileSecret = safe(turnstileSecret);
    }

    public boolean googleConfigured() { return !googleClientId.isBlank() && !googleClientSecret.isBlank(); }
    public String googleClientId() { return googleClientId; }
    public String turnstileSiteKey() { return turnstileSiteKey; }
    public boolean captchaEnabled() { return !turnstileSiteKey.isBlank() && !turnstileSecret.isBlank(); }
    public boolean emailVerificationConfigured() { return emailService.isConfigured() && !otpSecret.isBlank(); }

    public void register(String emailInput, String password, String name, String captcha, String ip) throws Exception {
        register(emailInput, password, name, captcha, ip, "localhost");
    }

    public void register(String emailInput, String password, String name, String captcha, String ip,
                         String hostname) throws Exception {
        register(emailInput, password, name, captcha, ip, hostname, false, false, "", "");
    }

    public void register(String emailInput, String password, String name, String captcha, String ip,
                         String hostname, boolean termsAccepted, boolean privacyAccepted,
                         String termsVersion, String privacyVersion) throws Exception {
        validateRegistrationConsent(termsAccepted, privacyAccepted, termsVersion, privacyVersion);
        enforceRateLimit(ip);
        validateCaptcha(captcha, ip, hostname);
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
        Document pending = existingPending;
        if (pending == null) {
            byte[] salt = new byte[16];
            RANDOM.nextBytes(salt);
            byte[] hash = derive(password.toCharArray(), salt, ITERATIONS);
            pending = new Document("_id", email).append("email", email)
                .append("displayName", displayName)
                .append("passwordSalt", Base64.getEncoder().encodeToString(salt))
                .append("passwordHash", Base64.getEncoder().encodeToString(hash))
                .append("passwordIterations", ITERATIONS).append("createdAt", new Date())
                .append("expiresAt", new Date(System.currentTimeMillis() + Duration.ofMinutes(30).toMillis()));
        }
        Date consentAcceptedAt = new Date();
        pending.append("termsVersion", TERMS_VERSION).append("privacyVersion", PRIVACY_VERSION)
            .append("termsAcceptedAt", consentAcceptedAt).append("privacyAcknowledgedAt", consentAcceptedAt);
        database.savePendingRegistration(pending);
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
                .append("emailVerified", true).append("role", "USER")
                .append("passwordSalt", pending.getString("passwordSalt"))
                .append("passwordHash", pending.getString("passwordHash"))
                .append("passwordIterations", pending.getInteger("passwordIterations", ITERATIONS))
                .append("termsVersion", pending.getString("termsVersion"))
                .append("privacyVersion", pending.getString("privacyVersion"))
                .append("termsAcceptedAt", pending.getDate("termsAcceptedAt"))
                .append("privacyAcknowledgedAt", pending.getDate("privacyAcknowledgedAt"))
                .append("createdAt", new Date()).append("updatedAt", new Date())
                .append("authProviders", List.of("password"));
            try {
                database.createUser(account);
            } catch (com.mongodb.MongoException duplicate) {
                if (database.findUserByEmail(email) == null) throw duplicate;
                throw new AuthException("An account with this email already exists.");
            }
            database.deletePendingRegistration(email);
            verified = user(bootstrapOwnerRole(database.findUserById(id)));
        } else {
            Document account = database.findUserByEmail(email);
            if (account == null || Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
                || !account.containsKey("passwordHash"))
                throw new AuthException("This verification request has expired. Please create a new account.");
            database.markEmailVerified(account.getString("_id"));
            verified = user(bootstrapOwnerRole(database.findUserById(account.getString("_id"))));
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
        if (account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false))) return;
        if (!canReceivePasswordReset(account)) return;
        try {
            sendCode(email, "reset", account.getString("displayName"));
        } catch (Exception error) {
            logRecoveryEmailFailure("password_reset_code", email, error);
        }
    }

    static boolean canReceivePasswordReset(Document account) {
        if (account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false))) return false;
        if (account.containsKey("passwordHash")) return true;
        Object providers = account.get("authProviders");
        return providers instanceof List<?> list && list.contains("google");
    }

    private static void logRecoveryEmailFailure(String stage, String email, Exception error) {
        Throwable root = error;
        while (root.getCause() != null && root.getCause() != root) root = root.getCause();
        String diagnostic = safe(root.getMessage());
        String providerError = diagnostic.matches("GMAIL_RELAY_(?:HTTP_[0-9]{3}|UNAUTHORIZED|INVALID_MESSAGE|DELIVERY_FAILED|MESSAGE_TOO_LARGE|MAIL_AUTHORIZATION_REQUIRED|UNKNOWN)")
            || diagnostic.equals("EMAIL_PROVIDER_NOT_CONFIGURED")
            ? diagnostic : root.getClass().getSimpleName();
        System.err.println("Recovery email failed: stage=" + stage + " type="
            + error.getClass().getSimpleName() + " provider_error=" + providerError
            + " email_hash=" + sha256(email).substring(0, 12) + ".");
    }

    public void resetPassword(String emailInput, String code, String newPassword, String ip) {
        enforceRateLimit(ip);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        validatePassword(newPassword);
        checkedChallenge(email, "reset", code);
        Document account = database.findUserByEmail(email);
        if (!canReceivePasswordReset(account))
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
        return login(emailInput, password, captcha, ip, "localhost");
    }

    public Login login(String emailInput, String password, String captcha, String ip, String hostname) throws Exception {
        enforceRateLimit(ip);
        validateCaptcha(captcha, ip, hostname);
        String email = normalizeEmail(emailInput);
        enforceRateLimit("account:" + sha256(email));
        Document found = database.findUserByEmail(email);
        if (found == null || !found.containsKey("passwordHash") || !verifyPassword(password, found))
            throw new AuthException("Email or password is incorrect.");
        if ("SUSPENDED".equals(found.getString("status")))
            throw new AuthException("This account is suspended. Contact Primesupa support.");
        if (!Boolean.TRUE.equals(found.getBoolean("emailVerified", false)))
            throw new AuthException("Please verify your email before signing in. Use the resend verification option.");
        return createLogin(user(bootstrapOwnerRole(found)));
    }

    public Login googleLogin(String idToken, String ip) throws Exception {
        return googleLogin(idToken, ip, "localhost");
    }

    public Login googleLogin(String idToken, String ip, String hostname) throws Exception {
        enforceRateLimit(ip);
        return completeGoogleLogin(idToken);
    }

    public Login googleCodeLogin(String authorizationCode, String redirectUri, String ip) throws Exception {
        enforceRateLimit(ip);
        if (!googleConfigured()) throw new AuthException("Google sign-in is not configured yet. Add GOOGLE_CLIENT_SECRET in Render.");
        if (authorizationCode == null || authorizationCode.isBlank() || authorizationCode.length() > 4096)
            throw new AuthException("Google authorization code is invalid. Please try again.");
        String stage = "origin_validation";
        try {
            java.net.URI origin = java.net.URI.create(redirectUri == null ? "" : redirectUri);
            String scheme = origin.getScheme();
            String host = origin.getHost();
            boolean secureOrigin = "https".equalsIgnoreCase(scheme);
            boolean localOrigin = "http".equalsIgnoreCase(scheme) && host != null
                && (host.equalsIgnoreCase("localhost") || host.equals("127.0.0.1"));
            String exactOrigin = scheme + "://" + origin.getRawAuthority();
            if ((!secureOrigin && !localOrigin) || host == null || origin.getRawUserInfo() != null
                || (origin.getRawPath() != null && !origin.getRawPath().isEmpty())
                || origin.getRawQuery() != null || origin.getRawFragment() != null
                || !exactOrigin.equals(redirectUri))
                throw new AuthException("Google sign-in origin is invalid. Refresh the page and try again.");

            String form = "code=" + URLEncoder.encode(authorizationCode, StandardCharsets.UTF_8)
                + "&client_id=" + URLEncoder.encode(googleClientId, StandardCharsets.UTF_8)
                + "&client_secret=" + URLEncoder.encode(googleClientSecret, StandardCharsets.UTF_8)
                + "&redirect_uri=" + URLEncoder.encode(redirectUri, StandardCharsets.UTF_8)
                + "&grant_type=authorization_code";
            HttpRequest request = HttpRequest.newBuilder(URI.create("https://oauth2.googleapis.com/token"))
                .timeout(Duration.ofSeconds(12))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form, StandardCharsets.UTF_8)).build();
            stage = "google_token_exchange";
            HttpResponse<String> response = GOOGLE_HTTP.send(request,
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() != 200) {
                String errorCode = googleOAuthErrorCode(response.body());
                System.err.println("Google OAuth token exchange rejected: status="
                    + response.statusCode() + " error=" + errorCode + ".");
                throw new AuthException("Google could not exchange the authorization code. Check the OAuth client configuration and try again.");
            }
            stage = "identity_token_parse";
            String idToken = JSON.readTree(response.body()).path("id_token").asText("");
            if (idToken.isBlank()) throw new AuthException("Google did not return a verifiable identity. Please try again.");
            stage = "identity_verification_and_account_link";
            return completeGoogleLogin(idToken);
        } catch (AuthException error) {
            throw error;
        } catch (Exception error) {
            Throwable cause = error;
            while (cause.getCause() != null && cause.getCause() != cause) cause = cause.getCause();
            System.err.println("Google OAuth failed: stage=" + stage + " cause="
                + cause.getClass().getSimpleName() + ".");
            throw new AuthException("Google sign-in could not be completed. Please try again.");
        }
    }

    static String googleOAuthErrorCode(String responseBody) {
        try {
            String code = JSON.readTree(responseBody == null ? "" : responseBody).path("error").asText("");
            return code.matches("[a-z_]{1,48}") ? code : "unknown";
        } catch (Exception ignored) {
            return "unknown";
        }
    }

    private Login completeGoogleLogin(String idToken) throws Exception {
        if (!googleConfigured()) throw new AuthException("Google sign-in is not configured yet.");
        if (idToken == null || idToken.length() > 12000) throw new AuthException("Google sign-in could not be verified.");
        GoogleIdTokenVerifier verifier = GOOGLE_VERIFIERS.computeIfAbsent(googleClientId, id ->
            new GoogleIdTokenVerifier.Builder(new NetHttpTransport(), GsonFactory.getDefaultInstance())
                .setAudience(List.of(id)).build());
        GoogleIdToken token = verifier.verify(idToken);
        if (token == null) throw new AuthException("Google sign-in could not be verified.");
        GoogleIdToken.Payload payload = token.getPayload();
        String sub = payload.getSubject();
        if (sub == null || sub.isBlank() || !Boolean.TRUE.equals(payload.getEmailVerified()))
            throw new AuthException("Google must confirm this email address before sign-in.");
        String email = normalizeEmail(payload.getEmail());
        enforceRateLimit("google:" + sha256(sub));
        Document account = database.findUserByGoogleSub(sub);
        String displayName = cleanName((String) payload.get("name"), email);
        String picture = safe((String) payload.get("picture"));
        if (account != null && "SUSPENDED".equals(account.getString("status")))
            throw new AuthException("This account is suspended. Contact Primesupa support.");
        if (account == null) {
            account = database.findUserByEmail(email);
            if (account != null) {
                database.linkGoogleIdentity(account.getString("_id"), sub, displayName, picture);
                account = database.findUserById(account.getString("_id"));
            } else {
                String id = java.util.UUID.randomUUID().toString();
                database.createUser(new Document("_id", id).append("email", email)
                    .append("displayName", displayName).append("picture", picture)
                    .append("emailVerified", true).append("role", "USER").append("googleSub", sub)
                    .append("createdAt", new Date()).append("updatedAt", new Date())
                    .append("authProviders", List.of("google")));
                account = database.findUserById(id);
            }
        }
        if ("SUSPENDED".equals(account.getString("status")))
            throw new AuthException("This account is suspended. Contact Primesupa support.");
        return createLogin(user(bootstrapOwnerRole(account)));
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
        String tokenHash = sha256(rawToken);
        Document session = database.findActiveSession(tokenHash);
        if (session == null) return null;
        database.touchSession(tokenHash, new Date());
        Document account = database.findUserById(session.getString("ownerId"));
        return account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
            || "SUSPENDED".equals(account.getString("status")) ? null : user(bootstrapOwnerRole(account));
    }

    public String activeSessionId(String rawToken) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) return null;
        Document session = database.findActiveSession(sha256(rawToken));
        return session == null ? null : session.getString("_id");
    }

    public void setSessionUserAgent(String rawToken, String userAgent) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) return;
        database.updateSessionUserAgent(sha256(rawToken), userAgent);
    }

    public void logout(String rawToken) {
        if (rawToken != null && !rawToken.isBlank() && rawToken.length() <= 256) database.deleteSession(sha256(rawToken));
    }

    Login createOAuthLogin(Document account) {
        if (account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false)))
            throw new AuthException("The identity provider could not verify this account.");
        if ("SUSPENDED".equals(account.getString("status")))
            throw new AuthException("This account is suspended. Contact Primesupa support.");
        return createLogin(user(bootstrapOwnerRole(account)));
    }

    /** Creates a new session for a user who already authenticated in the browser (desktop hand-off). */
    Login createDesktopLogin(User user) {
        if (user == null || "SUSPENDED".equals(user.status())) throw new AuthException("Sign-in could not be completed. Please try again.");
        return createLogin(user);
    }

    private Login createLogin(User user) {
        byte[] token = new byte[32]; RANDOM.nextBytes(token);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(token);
        database.createSession(user.id(), sha256(raw), new Date(System.currentTimeMillis() + SESSION_MILLIS));
        return new Login(user, raw);
    }

    void validateCaptcha(String token, String remoteIp, String expectedHostname) {
        if (token == null || token.isBlank() || token.length() > 2048)
            throw new AuthException("Please complete the security check and try again.");
        if (!captchaEnabled())
            throw new AuthException("Security verification is unavailable. Please try again later.");
        if (expectedHostname == null || expectedHostname.isBlank())
            throw new AuthException("Security verification could not confirm this website. Please refresh and try again.");

        try {
            String body = "secret=" + formEncode(turnstileSecret)
                + "&response=" + formEncode(token);
            if (remoteIp != null && !remoteIp.isBlank())
                body += "&remoteip=" + formEncode(remoteIp);
            HttpRequest request = HttpRequest.newBuilder(URI.create(TURNSTILE_SITEVERIFY))
                .timeout(Duration.ofSeconds(6))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8))
                .build();
            HttpResponse<String> response = TURNSTILE_HTTP.send(request,
                HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() != 200)
                throw new AuthException("Security verification is temporarily unavailable. Please try again shortly.");
            JsonNode result = JSON.readTree(response.body());
            if (!result.path("success").asBoolean(false))
                throw new AuthException("Security check failed. Please try again.");

            String returnedHostname = result.path("hostname").asText("").toLowerCase(Locale.ROOT);
            String expected = expectedHostname.toLowerCase(Locale.ROOT);
            boolean officialTestPair =
                (TEST_PASS_SITEKEY.equals(turnstileSiteKey) && TEST_PASS_SECRET.equals(turnstileSecret))
                || (TEST_FAIL_SITEKEY.equals(turnstileSiteKey) && TEST_FAIL_SECRET.equals(turnstileSecret));
            boolean hostnameMatches = officialTestPair
                ? "example.com".equals(returnedHostname)
                : expected.equals(returnedHostname);
            if (!hostnameMatches)
                throw new AuthException("Security check failed for this website. Please refresh and try again.");
        } catch (AuthException error) {
            throw error;
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new AuthException("Security verification is temporarily unavailable. Please try again shortly.");
        } catch (Exception error) {
            throw new AuthException("Security verification is temporarily unavailable. Please try again shortly.");
        }
    }

    private static String formEncode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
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
        if (password == null || password.length() > 128 || !hasUsablePasswordCredentials(user)) return false;
        byte[] salt = Base64.getDecoder().decode(user.getString("passwordSalt"));
        byte[] expected = Base64.getDecoder().decode(user.getString("passwordHash"));
        Object storedIterations = user.get("passwordIterations");
        int iterations = storedIterations instanceof Number number ? number.intValue() : ITERATIONS;
        byte[] actual = derive(password.toCharArray(), salt, iterations);
        return MessageDigest.isEqual(expected, actual);
    }

    static boolean hasUsablePasswordCredentials(Document user) {
        if (user == null) return false;
        Object saltValue = user.get("passwordSalt");
        Object hashValue = user.get("passwordHash");
        if (!(saltValue instanceof String saltText) || !(hashValue instanceof String hashText)
            || saltText.isBlank() || hashText.isBlank()) return false;
        try {
            if (Base64.getDecoder().decode(saltText).length != 16
                || Base64.getDecoder().decode(hashText).length != 32) return false;
        } catch (IllegalArgumentException invalidEncoding) {
            return false;
        }
        Object storedIterations = user.get("passwordIterations");
        int iterations = storedIterations instanceof Number number ? number.intValue() : ITERATIONS;
        return iterations >= 100_000 && iterations <= 2_000_000;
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
        if (email.length() > 254 || !email.matches("^[a-z0-9._%+-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$"))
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
    static boolean isOwnerEmail(String email) {
        try { return OWNER_EMAIL.equals(normalizeEmail(email)); }
        catch (AuthException invalid) { return false; }
    }

    private Document bootstrapOwnerRole(Document account) {
        if (account == null || !Boolean.TRUE.equals(account.getBoolean("emailVerified", false))
            || !isOwnerEmail(account.getString("email"))) return account;
        database.ensureOwnerRole(account.getString("_id"), OWNER_EMAIL);
        return database.findUserById(account.getString("_id"));
    }

    static User user(Document d) {
        if (d == null) return null;
        String role = d.getString("role");
        if (!("USER".equals(role) || "SUPPORT".equals(role) || "ANALYST".equals(role)
            || "ADMIN".equals(role) || "SUPER_ADMIN".equals(role))) role = "USER";
        String status = d.getString("status");
        if (!("ACTIVE".equals(status) || "SUSPENDED".equals(status))) status = "ACTIVE";
        return new User(d.getString("_id"), d.getString("email"), d.getString("displayName"),
            d.getString("picture"), Boolean.TRUE.equals(d.getBoolean("emailVerified")), role, status);
    }

    public static class AuthException extends RuntimeException {
        public AuthException(String message) { super(message); }
    }
    public static final class RateLimitException extends AuthException {
        public RateLimitException() { super("Too many attempts. Please wait a few minutes and try again."); }
        public RateLimitException(String message) { super(message); }
    }
}
