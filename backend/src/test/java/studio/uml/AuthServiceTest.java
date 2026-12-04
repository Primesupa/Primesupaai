package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AuthServiceTest {
    @Test
    void passwordPolicyRequiresTwelveToOneHundredTwentyEightCharacters() {
        assertDoesNotThrow(() -> AuthService.validatePassword("correct-horse-12"));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validatePassword("short"));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validatePassword("x".repeat(129)));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validatePassword(null));
    }
    @Test
    void emailIsTrimmedAndNormalizedBeforeStorage() {
        assertEquals("ayoub+test@example.com", AuthService.normalizeEmail("  Ayoub+Test@Example.COM  "));
        assertThrows(AuthService.AuthException.class, () -> AuthService.normalizeEmail("not-an-email"));
    }
    @Test
    void displayNameRemovesMarkupAndControlCharacters() {
        assertEquals("Ayoub", AuthService.cleanName("<Ayoub>" + (char) 0, "ayoub@example.com"));
        assertEquals("ayoub", AuthService.cleanName(" ", "ayoub@example.com"));
    }
    @Test
    void googleRequiresCredentialsButSelfHostedCaptchaDoesNot() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", EmailService.disabled(), "test-secret-for-captcha-architecture");
            assertFalse(auth.googleConfigured());
            assertTrue(auth.captchaEnabled());
            assertFalse(auth.emailVerificationConfigured());
        }
    }
    @Test
    void captchaChallengesAreSignedAndBoundToAuthentication() throws Exception {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", EmailService.disabled(), "test-secret-for-captcha-architecture");
            var challenge = new com.fasterxml.jackson.databind.ObjectMapper().readTree(auth.createCaptchaChallenge());
            assertFalse(challenge.path("signature").asText().isBlank());
            assertEquals("PBKDF2/SHA-256", challenge.path("parameters").path("algorithm").asText());
            assertEquals("auth", challenge.path("parameters").path("data").path("action").asText());
            assertTrue(challenge.path("parameters").path("expiresAt").asLong() > 0);
        }
    }
    @Test
    void captchaRejectsMissingAndMalformedPayloads() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", EmailService.disabled(), "test-secret-for-captcha-architecture");
            assertThrows(AuthService.AuthException.class, () -> auth.validateCaptcha(""));
            assertThrows(AuthService.AuthException.class, () -> auth.validateCaptcha("not-a-valid-payload"));
        }
    }
    @Test
    void rateLimiterBlocksTheThirteenthAttemptInAWindow() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "");
            for (int i = 0; i < 12; i++) auth.enforceRateLimit("test-ip");
            assertThrows(AuthService.RateLimitException.class, () -> auth.enforceRateLimit("test-ip"));
        }
    }
    @Test
    void verificationDigestIsContextBoundAndDoesNotStoreTheCode() {
        String digest = AuthService.otpDigest("stable-secret", "user@example.com", "verify", "123456");
        assertEquals(digest, AuthService.otpDigest("stable-secret", "user@example.com", "verify", "123456"));
        assertNotEquals(digest, AuthService.otpDigest("stable-secret", "user@example.com", "reset", "123456"));
        assertNotEquals(digest, AuthService.otpDigest("stable-secret", "other@example.com", "verify", "123456"));
        assertNotEquals(digest, AuthService.otpDigest("different-secret", "user@example.com", "verify", "123456"));
    }
}
