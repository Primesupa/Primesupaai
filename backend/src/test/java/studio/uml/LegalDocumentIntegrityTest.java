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
        assertTrue(termsHtml.contains("data-last-updated>15 December 2026</span>"));
        assertTrue(privacyHtml.contains("data-last-updated>15 December 2026</span>"));
        String sourceText = Files.readString(source);
        assertTrue(sourceText.contains("Effective date: 15 December 2026"));
        assertTrue(sourceText.contains("three per rolling 24-hour period"));
        assertTrue(sourceText.contains("Signed-in chat history is stored in the configured account database"));
        assertFalse(sourceText.contains("no self-service account deletion"));
        assertFalse(sourceText.contains("not a durable server-side chat archive"));
        assertTrue(privacyHtml.contains("export account data as JSON"));
        assertTrue(privacyHtml.contains("Support messages (name, email, subject, message and optional technical details) are stored for up to 12 months"));
        assertTrue(sourceText.contains("emailed to our support inbox through our email service"));
        assertTrue(privacyHtml.contains("Diagram text you ask Primesupa to render is sent to the Kroki rendering service."));
        assertFalse(privacyHtml.contains("A data export feature is not available"));
        assertTrue(termsHtml.contains("export eligible account data as JSON"));
        String providerScript = Files.readString(providers);
        for (String provider : java.util.List.of("Google Gemini API", "Google Sign-In", "Cloudflare Workers AI",
                "Cloudflare Turnstile", "MongoDB Atlas", "Render", "Tavily", "Kroki (kroki.io)", "Google Fonts", "jsDelivr", "Unsplash")) {
            assertTrue(providerScript.contains(provider), "Privacy provider list is missing " + provider);
        }
        assertEquals("552d0d7f2bd1200a15f0a6b4428c881e21d2029a23dcb96b74a382feb22f4197", ChatServer.sha256(terms));
        assertEquals("375d4d489677be99e9ad8799c8c980ab4e3ea3944564c7580b2a86d5601c439c", ChatServer.sha256(privacy));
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
