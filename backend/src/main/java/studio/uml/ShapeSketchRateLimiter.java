package studio.uml;

import java.util.ArrayDeque;
import java.util.concurrent.ConcurrentHashMap;

/** Per-user rolling limit for best-effort shape sketches. */
final class ShapeSketchRateLimiter {
    static final int MAX_REQUESTS_PER_MINUTE = 10;
    private static final long WINDOW_MILLIS = 60_000L;
    private final ConcurrentHashMap<String, ArrayDeque<Long>> buckets = new ConcurrentHashMap<>();

    boolean allow(String ownerId, long nowMillis) {
        if (ownerId == null || ownerId.isBlank()) return false;
        ArrayDeque<Long> bucket = buckets.computeIfAbsent(ownerId, ignored -> new ArrayDeque<>());
        synchronized (bucket) {
            long cutoff = nowMillis - WINDOW_MILLIS;
            while (!bucket.isEmpty() && bucket.peekFirst() <= cutoff) bucket.removeFirst();
            if (bucket.size() >= MAX_REQUESTS_PER_MINUTE) return false;
            bucket.addLast(nowMillis);
            return true;
        }
    }
}
