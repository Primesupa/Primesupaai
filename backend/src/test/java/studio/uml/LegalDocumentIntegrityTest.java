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
        Path notFound = Path.of("..", "frontend", "404.html");
        Path serverError = Path.of("..", "frontend", "500.html");
        assertTrue(Files.isRegularFile(terms));
        assertTrue(Files.isRegularFile(privacy));
        assertTrue(Files.isRegularFile(source));
        assertTrue(Files.isRegularFile(notFound));
        assertTrue(Files.isRegularFile(serverError));
        String termsHtml = Files.readString(terms);
        String privacyHtml = Files.readString(privacy);
        assertTrue(termsHtml.contains("data-last-updated>7 December 2026</span>"));
        assertTrue(privacyHtml.contains("data-last-updated>7 December 2026</span>"));
        assertTrue(Files.readString(source).contains("Effective date: 7 December 2026"));
        assertEquals("5a9937298b0860561529b516ae7191a44eaa8165ba30dc45ceb3ef1ca8e3248c", ChatServer.sha256(terms));
        assertEquals("70d09ccb29f70afa0a399e487368b13ce918e93f8d32accdfcc60f7e1f49c2ab", ChatServer.sha256(privacy));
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
