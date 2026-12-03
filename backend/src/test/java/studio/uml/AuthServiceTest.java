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
        assertEquals("ayoub+test@example.com",
            AuthService.normalizeEmail("  Ayoub+Test@Example.COM  "));
        assertThrows(AuthService.AuthException.class, () -> AuthService.normalizeEmail("not-an-email"));
    }

    @Test
    void displayNameRemovesMarkupAndControlCharacters() {
        assertEquals("Ayoub", AuthService.cleanName("<Ayoub>" + (char) 0, "ayoub@example.com"));
        assertEquals("ayoub", AuthService.cleanName(" ", "ayoub@example.com"));
    }

    @Test
    void authProvidersRemainDisabledWithoutProviderCredentials() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", "", "", "");
            assertFalse(auth.googleConfigured());
            assertFalse(auth.turnstileConfigured());
            assertEquals("", auth.turnstileSiteKey());
        }
    }

    @Test
    void rateLimiterBlocksTheThirteenthAttemptInAWindow() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", "", "", "");
            for (int i = 0; i < 12; i++) auth.enforceRateLimit("test-ip");
            assertThrows(AuthService.RateLimitException.class, () -> auth.enforceRateLimit("test-ip"));
        }
    }
}
