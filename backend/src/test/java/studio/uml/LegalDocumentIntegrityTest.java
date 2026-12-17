package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class LegalDocumentIntegrityTest {
    @Test
    void publicLegalPagesKeepTheApprovedDateAndPinnedContentHashes() throws Exception {
        Path terms = Path.of("..", "frontend", "terms.html");
        Path privacy = Path.of("..", "frontend", "privacy.html");
        Path source = Path.of("..", "docs", "TERMS_OF_SERVICE_AND_PRIVACY.md");
        Path providers = Path.of("..", "frontend", "legal-providers.js");
        Path notFound = Path.of("..", "frontend", "404.html");
        Path serverError = Path.of("..", "frontend", "500.html");
        assertTrue(Files.isRegularFile(terms));
        assertTrue(Files.isRegularFile(privacy));
        assertTrue(Files.isRegularFile(source));
        assertTrue(Files.isRegularFile(providers));
        assertTrue(Files.isRegularFile(notFound));
        assertTrue(Files.isRegularFile(serverError));
        String termsHtml = Files.readString(terms);
        String privacyHtml = Files.readString(privacy);
        assertTrue(termsHtml.contains("data-last-updated>17 December 2026</strong>"));
        assertTrue(privacyHtml.contains("data-last-updated>17 December 2026</strong>"));
        String sourceText = Files.readString(source);
        assertTrue(sourceText.contains("Effective date: 17 December 2026"));
        assertTrue(sourceText.contains("three per rolling 24-hour period"));
        assertTrue(sourceText.contains("Signed-in chat history is stored in the configured account database"));
        assertFalse(sourceText.contains("no self-service account deletion"));
        assertFalse(sourceText.contains("not a durable server-side chat archive"));
        assertTrue(privacyHtml.contains("export account data as JSON"));
        assertTrue(privacyHtml.contains("GitHub sign-in"));
        assertTrue(privacyHtml.contains("Discord sign-in"));
        assertTrue(privacyHtml.contains("GitHub or Discord account ID, username, verified email address, and display name"));
        assertTrue(privacyHtml.contains("does not request avatars or other profile information"));
        assertTrue(privacyHtml.contains("Support messages (name, email, subject, message and optional technical details) are stored for up to 12 months"));
        assertTrue(sourceText.contains("emailed to our support inbox through our email service"));
        assertTrue(privacyHtml.contains("Diagram text you ask Primesupa to render is sent to the Kroki rendering service."));
        assertFalse(privacyHtml.contains("A data export feature is not available"));
        assertFalse(termsHtml.contains("API credentials") || privacyHtml.contains("API credentials"));
        assertFalse(termsHtml.contains("Gemini") || privacyHtml.contains("Gemini"));
        assertTrue(termsHtml.contains("export eligible account data as JSON"));
        String providerScript = Files.readString(providers);
        for (String provider : java.util.List.of("Google Sign-In", "GitHub OAuth", "Discord OAuth", "Cloudflare Workers AI",
                "Cloudflare Turnstile", "MongoDB Atlas", "Render", "Tavily", "Kroki (kroki.io)", "Google Fonts", "jsDelivr")) {
            assertTrue(providerScript.contains(provider), "Privacy provider list is missing " + provider);
        }
        assertFalse(providerScript.contains("Unsplash"), "the removed image provider must not remain disclosed");
        assertFalse(providerScript.contains("Gemini"), "public legal copy must use the Fleurbyte product identity");
        assertFalse(termsHtml.contains("API key") || privacyHtml.contains("API key"), "public legal pages must not disclose credential terminology");
        assertTrue(termsHtml.contains("Fleurbyte") && termsHtml.contains("PRIMESUPA"));
        assertTrue(privacyHtml.contains("Fleurbyte") && privacyHtml.contains("PRIMESUPA"));
        assertEquals("973f6e51a36a47fba123d1d804ea08686da3c14e29a797b100f65ffe8ddaf620", ChatServer.sha256(terms));
        assertEquals("8c3578022b0cf14d8296d6cb57d39d27455426f1d77bbbebc9d25954a3a5aedb", ChatServer.sha256(privacy));
        String notFoundHtml = Files.readString(notFound);
        String serverErrorHtml = Files.readString(serverError);
        assertTrue(notFoundHtml.contains("404") && notFoundHtml.contains("Return to Primesupa"));
        assertTrue(serverErrorHtml.contains("500") && serverErrorHtml.contains("Your work is safe"));
    }

    @Test
    void httpErrorsUseStableCodesAndFriendlyStructuredMessages() throws Exception {
        assertEquals("VALIDATION_ERROR", ChatServer.errorCodeForStatus(400));
        assertEquals("SESSION_EXPIRED", ChatServer.errorCodeForStatus(401));
        assertEquals("NOT_FOUND", ChatServer.errorCodeForStatus(404));
        assertEquals("RATE_LIMITED", ChatServer.errorCodeForStatus(429));
        assertEquals("SERVICE_UNAVAILABLE", ChatServer.errorCodeForStatus(503));
        assertEquals("UPSTREAM_TIMEOUT", ChatServer.errorCodeForStatus(504));
        assertEquals("INTERNAL_ERROR", ChatServer.errorCodeForStatus(500));

        var response = ChatServer.structuredErrorPayload(503, "{\"error\":\"Usage information is temporarily unavailable.\"}");
        assertEquals("SERVICE_UNAVAILABLE", response.path("errorCode").asText());
        assertEquals("Usage information is temporarily unavailable.", response.path("message").asText());
        var fallback = ChatServer.structuredErrorPayload(404, "{}");
        assertEquals("That resource could not be found.", fallback.path("message").asText());
    }
}
