package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ChatRequestLimiterTest {
    @Test
    void allowsTwentyRequestsAndRejectsTheTwentyFirstInTheRollingMinute() {
        ChatRequestLimiter limiter = new ChatRequestLimiter();
        for (int i = 0; i < 20; i++) {
            var attempt = limiter.acquire("owner", 1_000L + i);
            assertTrue(attempt.allowed());
            attempt.permit().close();
        }
        var blocked = limiter.acquire("owner", 2_000L);
        assertFalse(blocked.allowed());
        assertTrue(blocked.retryAfterSeconds() >= 1);
        assertTrue(limiter.acquire("owner", 61_000L).allowed());
    }

    @Test
    void allowsOnlyTwoConcurrentRequestsPerUser() {
        ChatRequestLimiter limiter = new ChatRequestLimiter();
        var first = limiter.acquire("owner", 1_000L);
        var second = limiter.acquire("owner", 1_001L);
        var third = limiter.acquire("owner", 1_002L);
        assertTrue(first.allowed());
        assertTrue(second.allowed());
        assertFalse(third.allowed());
        first.permit().close();
        assertTrue(limiter.acquire("owner", 1_003L).allowed());
        second.permit().close();
    }

    @Test
    void permitIsReleasedWhenRequestProcessingThrows() {
        ChatRequestLimiter limiter = new ChatRequestLimiter();
        var attempt = limiter.acquire("owner", 1_000L);
        assertThrows(IllegalStateException.class, () -> {
            try (ChatRequestLimiter.Permit ignored = attempt.permit()) {
                throw new IllegalStateException("simulated handler failure");
            }
        });
        assertTrue(limiter.acquire("owner", 1_001L).allowed());
        assertTrue(limiter.acquire("owner", 1_002L).allowed());
    }
}
