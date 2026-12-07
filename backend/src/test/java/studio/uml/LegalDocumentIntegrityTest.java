package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class LegalDocumentIntegrityTest {
    @Test
    void publicLegalPagesShareTheCurrentEffectiveDateAndHaveSha256Digests() throws Exception {
        Path terms = Path.of("..", "frontend", "terms.html");
        Path privacy = Path.of("..", "frontend", "privacy.html");
        Path source = Path.of("..", "docs", "TERMS_OF_SERVICE_AND_PRIVACY.md");
        assertTrue(Files.isRegularFile(terms));
        assertTrue(Files.isRegularFile(privacy));
        assertTrue(Files.isRegularFile(source));
        String termsHtml = Files.readString(terms);
        String privacyHtml = Files.readString(privacy);
        assertTrue(termsHtml.contains("data-last-updated>7 December 2026</span>"));
        assertTrue(privacyHtml.contains("data-last-updated>7 December 2026</span>"));
        assertTrue(Files.readString(source).contains("Effective date: 7 December 2026"));
        assertTrue(ChatServer.sha256(terms).matches("[a-f0-9]{64}"));
        assertTrue(ChatServer.sha256(privacy).matches("[a-f0-9]{64}"));
        assertNotEquals(ChatServer.sha256(terms), ChatServer.sha256(privacy));
    }

    @Test
    void httpErrorsUseStableMachineReadableCodes() {
        assertEquals("VALIDATION_ERROR", ChatServer.errorCodeForStatus(400));
        assertEquals("SESSION_EXPIRED", ChatServer.errorCodeForStatus(401));
        assertEquals("NOT_FOUND", ChatServer.errorCodeForStatus(404));
        assertEquals("RATE_LIMITED", ChatServer.errorCodeForStatus(429));
        assertEquals("SERVICE_UNAVAILABLE", ChatServer.errorCodeForStatus(503));
        assertEquals("INTERNAL_ERROR", ChatServer.errorCodeForStatus(500));
    }
}
