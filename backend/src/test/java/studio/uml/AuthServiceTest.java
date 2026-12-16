package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AuthServiceTest {
    @Test
    void emailRegistrationRequiresExplicitAcceptanceOfTheCurrentLegalDocuments() {
        assertDoesNotThrow(() -> AuthService.validateRegistrationConsent(true, true,
            AuthService.TERMS_VERSION, AuthService.PRIVACY_VERSION));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validateRegistrationConsent(
            false, true, AuthService.TERMS_VERSION, AuthService.PRIVACY_VERSION));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validateRegistrationConsent(
            true, false, AuthService.TERMS_VERSION, AuthService.PRIVACY_VERSION));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validateRegistrationConsent(
            true, true, "outdated", AuthService.PRIVACY_VERSION));
        assertThrows(AuthService.AuthException.class, () -> AuthService.validateRegistrationConsent(
            true, true, AuthService.TERMS_VERSION, "outdated"));
    }

    @Test
    void ownerEmailMatchingIsNormalizedAndDoesNotGrantOtherAddresses() {
        assertTrue(AuthService.isOwnerEmail(" YOUbs4reall@gmail.com "));
        assertTrue(AuthService.isOwnerEmail("youbs4reall@gmail.com"));
        assertFalse(AuthService.isOwnerEmail("youbs4reall+other@gmail.com"));
        assertFalse(AuthService.isOwnerEmail("attacker@gmail.com"));
        assertFalse(AuthService.isOwnerEmail("not-an-email"));
    }

    @Test
    void legacyUserConstructorDefaultsToLeastPrivilegedRole() {
        AuthService.User user = new AuthService.User("id", "user@example.test", "User", "", true);
        assertEquals("USER", user.role());
        assertFalse(user.hasRole("ADMIN"));
        assertFalse(user.hasRole("SUPER_ADMIN"));
    }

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
    void acceptsInternationalCountryCodeAndUniversityEmailDomains() {
        assertEquals("support@univ.com", AuthService.normalizeEmail("Support@Univ.com"));
        assertEquals("student@univ.dz", AuthService.normalizeEmail("Student@Univ.dz"));
        assertEquals("student@univ.fr", AuthService.normalizeEmail("Student@Univ.fr"));
        assertEquals("ayoub@mail.univ.dz", AuthService.normalizeEmail("Ayoub@mail.univ.dz"));
    }

    @Test
    void rejectsMalformedEmailDomainsAndSingleCharacterSuffixes() {
        assertThrows(AuthService.AuthException.class, () -> AuthService.normalizeEmail("person@-univ.dz"));
        assertThrows(AuthService.AuthException.class, () -> AuthService.normalizeEmail("person@univ-.dz"));
        assertThrows(AuthService.AuthException.class, () -> AuthService.normalizeEmail("person@univ.d"));
        assertThrows(AuthService.AuthException.class, () -> AuthService.normalizeEmail("person@univ..dz"));
    }

    @Test
    void legacyAccountsWithoutRoleOrStatusUseSafeDefaultsInsteadOfThrowing() {
        org.bson.Document legacy = new org.bson.Document("_id", "legacy-user")
            .append("email", "legacy@example.com").append("displayName", "Legacy")
            .append("emailVerified", true);
        AuthService.User mapped = AuthService.user(legacy);
        assertEquals("USER", mapped.role());
        assertEquals("ACTIVE", mapped.status());
        assertTrue(mapped.emailVerified());

        legacy.put("role", null);
        legacy.put("status", null);
        mapped = AuthService.user(legacy);
        assertEquals("USER", mapped.role());
        assertEquals("ACTIVE", mapped.status());
    }

    @Test
    void malformedLegacyPasswordFieldsAreRejectedAsInvalidCredentialsNotServerErrors() {
        assertFalse(AuthService.hasUsablePasswordCredentials(null));
        assertFalse(AuthService.hasUsablePasswordCredentials(new org.bson.Document("passwordHash", "present")));
        assertFalse(AuthService.hasUsablePasswordCredentials(new org.bson.Document("passwordSalt", "bad")
            .append("passwordHash", "bad")));
        assertFalse(AuthService.hasUsablePasswordCredentials(new org.bson.Document("passwordSalt",
            java.util.Base64.getEncoder().encodeToString(new byte[16])).append("passwordHash",
            java.util.Base64.getEncoder().encodeToString(new byte[32])).append("passwordIterations", 1)));
        assertTrue(AuthService.hasUsablePasswordCredentials(new org.bson.Document("passwordSalt",
            java.util.Base64.getEncoder().encodeToString(new byte[16])).append("passwordHash",
            java.util.Base64.getEncoder().encodeToString(new byte[32])).append("passwordIterations", 600_000)));
    }

    @Test
    void displayNameRemovesMarkupAndControlCharacters() {
        assertEquals("Ayoub", AuthService.cleanName("<Ayoub>" + (char) 0, "ayoub@example.com"));
        assertEquals("ayoub", AuthService.cleanName(" ", "ayoub@example.com"));
    }

    @Test
    void googleRequiresCredentialsAndTurnstileRequiresBothKeys() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService withoutKeys = new AuthService(database, "", EmailService.disabled(), "otp-secret", "", "");
            AuthService withKeys = new AuthService(database, "", EmailService.disabled(), "otp-secret",
                "1x00000000000000000000AA", "1x0000000000000000000000000000000AA");
            assertFalse(withoutKeys.googleConfigured());
            assertFalse(withoutKeys.captchaEnabled());
            assertTrue(withKeys.captchaEnabled());
            assertFalse(withKeys.emailVerificationConfigured());
        }
    }

    @Test
    void googleOAuthCodeFlowRequiresBothClientIdAndServerSecret() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService withoutSecret = new AuthService(database, "client-id", EmailService.disabled(),
                "otp-secret", "", "", "");
            assertFalse(withoutSecret.googleConfigured());
            AuthService.AuthException error = assertThrows(AuthService.AuthException.class,
                () -> withoutSecret.googleCodeLogin("code", "https://uml-studio-6lko.onrender.com", "127.0.0.1"));
            assertTrue(error.getMessage().contains("GOOGLE_CLIENT_SECRET"));
        }
    }

    @Test
    void googleOAuthErrorLoggingUsesOnlySafeProviderErrorCodes() {
        assertEquals("invalid_grant", AuthService.googleOAuthErrorCode("{\"error\":\"invalid_grant\",\"error_description\":\"sensitive details\"}"));
        assertEquals("unknown", AuthService.googleOAuthErrorCode("{not-json"));
        assertEquals("unknown", AuthService.googleOAuthErrorCode("{\"error\":\"Invalid client with details\"}"));
    }

    @Test
    void googleIdentityVerificationDoesNotRequireTurnstile() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", EmailService.disabled(), "otp-secret", "", "");
            AuthService.AuthException error = assertThrows(AuthService.AuthException.class,
                () -> auth.googleLogin("unused", "127.0.0.1", "localhost"));
            assertEquals("Google sign-in is not configured yet.", error.getMessage());
        }
    }


    @Test
    void verifiedGoogleOnlyAccountsCanSetTheirFirstPasswordByEmailRecovery() {
        org.bson.Document googleOnly = new org.bson.Document("emailVerified", true)
            .append("authProviders", java.util.List.of("google"));
        org.bson.Document passwordAccount = new org.bson.Document("emailVerified", true)
            .append("authProviders", java.util.List.of("google", "password"))
            .append("passwordHash", "stored-hash");
        org.bson.Document unverified = new org.bson.Document("emailVerified", false)
            .append("authProviders", java.util.List.of("google"));
        org.bson.Document unknownProvider = new org.bson.Document("emailVerified", true)
            .append("authProviders", java.util.List.of("unknown"));

        assertTrue(AuthService.canReceivePasswordReset(googleOnly));
        assertTrue(AuthService.canReceivePasswordReset(passwordAccount));
        assertFalse(AuthService.canReceivePasswordReset(unverified));
        assertFalse(AuthService.canReceivePasswordReset(unknownProvider));
        assertFalse(AuthService.canReceivePasswordReset(null));
    }

    @Test
    void turnstileRejectsMissingTokensBeforeCallingCloudflare() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService auth = new AuthService(database, "", EmailService.disabled(), "otp-secret",
                "1x00000000000000000000AA", "1x0000000000000000000000000000000AA");
            assertThrows(AuthService.AuthException.class, () -> auth.validateCaptcha("", "127.0.0.1", "localhost"));
            assertThrows(AuthService.AuthException.class,
                () -> auth.validateCaptcha("x".repeat(2049), "127.0.0.1", "localhost"));
        }
    }

    @Test
    void officialTurnstileTestKeyPairsPassAndFailSiteverify() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            AuthService alwaysPass = new AuthService(database, "", EmailService.disabled(), "otp-secret",
                "1x00000000000000000000AA", "1x0000000000000000000000000000000AA");
            AuthService alwaysFail = new AuthService(database, "", EmailService.disabled(), "otp-secret",
                "2x00000000000000000000AB", "2x0000000000000000000000000000000AA");

            assertDoesNotThrow(() -> alwaysPass.validateCaptcha("XXXX.DUMMY.TOKEN.XXXX", "127.0.0.1", "localhost"));
            assertThrows(AuthService.AuthException.class,
                () -> alwaysFail.validateCaptcha("XXXX.DUMMY.TOKEN.XXXX", "127.0.0.1", "localhost"));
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
