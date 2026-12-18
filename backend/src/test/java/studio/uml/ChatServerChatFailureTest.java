package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ChatServerChatFailureTest {
    @Test
    void modelAndImagePipelineFailuresProduceRetryableJsonPayload() {
        var payload = ChatServer.chatFailurePayload("Primesupa is temporarily unavailable. Please try again.");
        assertEquals("Primesupa is temporarily unavailable. Please try again.", payload.path("error").asText());
        assertEquals(payload.path("error").asText(), payload.path("message").asText());
        assertEquals("UPSTREAM_ERROR", payload.path("errorCode").asText());
        assertTrue(payload.path("retryable").asBoolean());
    }

    @Test
    void missingFailureMessageUsesSafeFallback() {
        var payload = ChatServer.chatFailurePayload(" ");
        assertEquals("Primesupa is temporarily unavailable. Please try again.", payload.path("message").asText());
        assertTrue(payload.path("retryable").asBoolean());
    }
}


    @Test
    void providerBusyFailureHasClearBrandSafeRetryMessage() {
        var payload = ChatServer.chatFailurePayload("Primesupa is busy, please retry in a moment.");
        assertEquals("Primesupa is busy, please retry in a moment.", payload.path("error").asText());
        assertFalse(payload.path("error").asText().toLowerCase().contains("gemini"));
        assertTrue(payload.path("retryable").asBoolean());
    }
