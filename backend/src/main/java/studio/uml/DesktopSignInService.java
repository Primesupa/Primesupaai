package studio.uml;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.function.LongSupplier;
import java.util.regex.Pattern;

/**
 * Hands a browser sign-in over to the desktop app without ever putting a session in a URL.
 * The signed-in browser requests a one-time code bound to a PKCE-style challenge; the desktop app
 * redeems it with the matching verifier and receives its own session cookie. Codes are random,
 * short-lived, single-use and kept only in memory (hashed).
 */
final class DesktopSignInService {
    static final long CODE_TTL_MILLIS = 120_000L;
    static final int MAX_PENDING = 500;
    static final int MAX_REQUESTS_PER_MINUTE = 30;
    private static final int MAX_TRACKED_CLIENTS = 5_000;
    private static final Pattern CHALLENGE = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final Pattern CODE = Pattern.compile("[A-Za-z0-9_-]{43}");
    private static final Pattern VERIFIER = Pattern.compile("[A-Za-z0-9_-]{43,128}");
    private static final SecureRandom RANDOM = new SecureRandom();

    private record Pending(AuthService.User user, String challenge, long expiresAt) {}

    private final LongSupplier clock;
    private final Map<String, Pending> pending = new HashMap<>();
    private final Map<String, ArrayDeque<Long>> requests = new HashMap<>();

    DesktopSignInService() {
        this(System::currentTimeMillis);
    }

    DesktopSignInService(LongSupplier clock) {
        this.clock = clock;
    }

    /** Returns a one-time code for the signed-in user, or null if the challenge is malformed or the store is full. */
    synchronized String issue(AuthService.User user, String challenge) {
        if (user == null || challenge == null || !CHALLENGE.matcher(challenge).matches()) return null;
        long now = clock.getAsLong();
        purgeExpired(now);
        if (pending.size() >= MAX_PENDING) return null;
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String code = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        pending.put(sha256Url(code), new Pending(user, challenge, now + CODE_TTL_MILLIS));
        return code;
    }

    /** Redeems a code exactly once. Returns the user when the verifier matches the stored challenge, otherwise null. */
    synchronized AuthService.User redeem(String code, String verifier) {
        if (code == null || verifier == null || !CODE.matcher(code).matches() || !VERIFIER.matcher(verifier).matches()) return null;
        long now = clock.getAsLong();
        purgeExpired(now);
        Pending entry = pending.remove(sha256Url(code));
        if (entry == null || entry.expiresAt() <= now) return null;
        boolean matches = MessageDigest.isEqual(
            sha256Url(verifier).getBytes(StandardCharsets.UTF_8), entry.challenge().getBytes(StandardCharsets.UTF_8));
        return matches ? entry.user() : null;
    }

    /** Sliding one-minute limit per client address. */
    synchronized boolean allow(String clientKey) {
        long now = clock.getAsLong();
        String key = clientKey == null || clientKey.isBlank() ? "unknown" : clientKey;
        if (requests.size() > MAX_TRACKED_CLIENTS) requests.clear();
        ArrayDeque<Long> window = requests.computeIfAbsent(key, ignored -> new ArrayDeque<>());
        while (!window.isEmpty() && window.peekFirst() <= now - 60_000L) window.removeFirst();
        if (window.size() >= MAX_REQUESTS_PER_MINUTE) return false;
        window.addLast(now);
        return true;
    }

    synchronized int pendingCount() {
        return pending.size();
    }

    private void purgeExpired(long now) {
        Iterator<Map.Entry<String, Pending>> iterator = pending.entrySet().iterator();
        while (iterator.hasNext()) if (iterator.next().getValue().expiresAt() <= now) iterator.remove();
    }

    static String sha256Url(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 is unavailable.", error);
        }
    }
}
