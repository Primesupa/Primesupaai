package studio.uml;

import java.util.function.BooleanSupplier;
import java.util.function.Consumer;

/** Retries MongoDB schema setup indefinitely with a bounded exponential backoff. */
final class SchemaInitializationRetry {
    @FunctionalInterface interface Attempt { void initialize() throws Exception; }
    @FunctionalInterface interface Sleeper { void sleep(long millis) throws InterruptedException; }

    private SchemaInitializationRetry() {}

    static long delayAfterFailure(int failures) {
        if (failures <= 1) return 2_000L;
        if (failures == 2) return 5_000L;
        if (failures == 3) return 15_000L;
        return 30_000L;
    }

    static void runUntilReady(BooleanSupplier ready, Attempt attempt, Sleeper sleeper,
                              Consumer<Exception> onFailure) {
        int failures = 0;
        while (!ready.getAsBoolean()) {
            try {
                attempt.initialize();
                failures = 0;
            } catch (Exception error) {
                failures++;
                onFailure.accept(error);
                try {
                    sleeper.sleep(delayAfterFailure(failures));
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }
}
