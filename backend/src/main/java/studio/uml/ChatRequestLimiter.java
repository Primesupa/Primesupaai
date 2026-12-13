package studio.uml;

import java.util.ArrayDeque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/** Per-authenticated-user rolling chat request and concurrency limits. */
final class ChatRequestLimiter {
    static final int MAX_REQUESTS_PER_MINUTE = 20;
    static final int MAX_CONCURRENT_REQUESTS = 2;
    static final long WINDOW_MILLIS = 60_000L;

    private final ConcurrentHashMap<String, Bucket> buckets = new ConcurrentHashMap<>();

    Attempt acquire(String ownerId, long nowMillis) {
        if (ownerId == null || ownerId.isBlank()) throw new IllegalArgumentException("A chat owner is required.");
        Bucket bucket = buckets.computeIfAbsent(ownerId, ignored -> new Bucket());
        synchronized (bucket) {
            long cutoff = nowMillis - WINDOW_MILLIS;
            while (!bucket.requests.isEmpty() && bucket.requests.peekFirst() <= cutoff) {
                bucket.requests.removeFirst();
            }
            if (bucket.requests.size() >= MAX_REQUESTS_PER_MINUTE) {
                long remaining = bucket.requests.peekFirst() + WINDOW_MILLIS - nowMillis;
                return new Attempt(null, Math.max(1L, (remaining + 999L) / 1000L));
            }
            if (bucket.active >= MAX_CONCURRENT_REQUESTS) return new Attempt(null, 1L);
            bucket.active++;
            bucket.requests.addLast(nowMillis);
            return new Attempt(new Permit(bucket), 0L);
        }
    }

    record Attempt(Permit permit, long retryAfterSeconds) {
        boolean allowed() { return permit != null; }
    }

    private static final class Bucket {
        private final ArrayDeque<Long> requests = new ArrayDeque<>();
        private int active;
    }

    static final class Permit implements AutoCloseable {
        private final Bucket bucket;
        private final AtomicBoolean closed = new AtomicBoolean();

        private Permit(Bucket bucket) { this.bucket = bucket; }

        @Override public void close() {
            if (!closed.compareAndSet(false, true)) return;
            synchronized (bucket) {
                if (bucket.active > 0) bucket.active--;
            }
        }
    }
}
