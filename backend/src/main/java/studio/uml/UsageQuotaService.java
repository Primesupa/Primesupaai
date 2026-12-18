package studio.uml;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

/**
 * Shared quota contract. Production storage is MongoDB; tests can inject a deterministic store.
 * A reservation is charged only after commit. Uncommitted reservations are leased for five minutes.
 */
public final class UsageQuotaService {
    public enum Kind { IMAGE, PDF, PDF_UPLOAD, TRANSCRIBE, TRANSCRIBE_LIVE, SUPPORT }

    public record Reservation(String reservationId, Kind kind, String ownerId) {
        public Reservation {
            Objects.requireNonNull(reservationId);
            Objects.requireNonNull(kind);
            Objects.requireNonNull(ownerId);
        }
    }

    public interface Store {
        Reservation reserve(Kind kind, String ownerId, int hourlyLimit, int dailyLimit,
                            int globalDailyCap, long nowMillis);
        void commit(Reservation reservation, long nowMillis);
        void release(Reservation reservation, long nowMillis);
        long countToday(Kind kind, String ownerId, long midnightUtcMillis, long nowMillis);
    }

    public static final class QuotaExceededException extends IllegalStateException {
        public QuotaExceededException(String message) { super(message); }
    }

    private final Store store;
    private final Clock clock;

    public UsageQuotaService(Store store) { this(store, Clock.systemUTC()); }

    UsageQuotaService(Store store, Clock clock) {
        this.store = Objects.requireNonNull(store);
        this.clock = Objects.requireNonNull(clock);
    }

    /**
     * Reserves capacity in persistent storage. The store performs the conditional atomic update.
     * IMAGE uses a rolling hour and UTC calendar day; PDF uses rolling one-hour and 24-hour windows.
     * PDF_UPLOAD, TRANSCRIBE and TRANSCRIBE_LIVE use separate rolling one-minute limits.
     */
    public Reservation reserve(Kind kind, String ownerId, int hourlyLimit, int dailyLimit,
                               int globalDailyCap) {
        if (kind == null || ownerId == null || ownerId.isBlank() || hourlyLimit < 1
            || dailyLimit < 0 || globalDailyCap < 0) {
            throw new IllegalArgumentException("Invalid usage reservation.");
        }
        try {
            return store.reserve(kind, ownerId, hourlyLimit, dailyLimit, globalDailyCap, clock.millis());
        } catch (QuotaExceededException limited) {
            throw limited;
        } catch (RuntimeException unavailable) {
            throw new IllegalStateException("Usage limits are temporarily unavailable. Please try again.");
        }
    }

    public void commit(Reservation reservation) {
        try { store.commit(Objects.requireNonNull(reservation), clock.millis()); }
        catch (RuntimeException unavailable) {
            throw new IllegalStateException("Usage limits are temporarily unavailable. Please try again.");
        }
    }

    public void release(Reservation reservation) {
        if (reservation == null) return;
        try { store.release(reservation, clock.millis()); }
        catch (RuntimeException unavailable) {
            throw new IllegalStateException("Usage limits are temporarily unavailable. Please try again.");
        }
    }

    public long imagesUsedToday(String ownerId) {
        return countToday(Kind.IMAGE, ownerId);
    }

    public long pdfsGeneratedToday(String ownerId) {
        return countToday(Kind.PDF, ownerId);
    }

    private long countToday(Kind kind, String ownerId) {
        if (ownerId == null || ownerId.isBlank()) return 0;
        long midnight = Instant.ofEpochMilli(clock.millis()).atZone(ZoneOffset.UTC)
            .truncatedTo(ChronoUnit.DAYS).toInstant().toEpochMilli();
        try { return store.countToday(kind, ownerId, midnight, clock.millis()); }
        catch (RuntimeException unavailable) {
            throw new IllegalStateException("Usage information is temporarily unavailable. Please try again.");
        }
    }

    static String quotaMessage(Kind kind) {
        return switch (kind) {
            case IMAGE -> "You’ve reached your image limit. Please wait for the quota to reset.";
            case PDF -> "PDF limit reached: up to 10 successful PDFs per hour and 30 per day.";
            case PDF_UPLOAD -> "PDF upload limit reached. Please wait a minute and try again.";
            case TRANSCRIBE -> "Voice transcription is limited to 20 requests per minute. Please wait and retry.";
            case TRANSCRIBE_LIVE -> "Live voice preview is limited to 40 requests per minute. Please wait and retry.";
            case SUPPORT -> "You’ve reached the support request limit. Please wait before sending another request.";
        };
    }

    static Reservation newReservation(Kind kind, String ownerId) {
        return new Reservation(UUID.randomUUID().toString(), kind, ownerId);
    }
}
