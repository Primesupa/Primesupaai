package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class SchemaInitializationRetryTest {
    @Test
    void retriesTransientDatabaseFailuresUntilFakeDatabaseBecomesReady() {
        AtomicBoolean ready = new AtomicBoolean(false);
        AtomicInteger attempts = new AtomicInteger();
        List<Long> delays = new ArrayList<>();

        SchemaInitializationRetry.runUntilReady(ready::get, () -> {
            if (attempts.incrementAndGet() < 3) throw new IllegalStateException("temporary database outage");
            ready.set(true);
        }, delays::add, error -> { });

        assertTrue(ready.get());
        assertEquals(3, attempts.get());
        assertEquals(List.of(2_000L, 5_000L), delays);
    }

    @Test
    void backoffCapsAtThirtySecondsAndContinuesIndefinitely() {
        assertEquals(2_000L, SchemaInitializationRetry.delayAfterFailure(1));
        assertEquals(5_000L, SchemaInitializationRetry.delayAfterFailure(2));
        assertEquals(15_000L, SchemaInitializationRetry.delayAfterFailure(3));
        assertEquals(30_000L, SchemaInitializationRetry.delayAfterFailure(4));
        assertEquals(30_000L, SchemaInitializationRetry.delayAfterFailure(50));
    }
}
