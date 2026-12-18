package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Policy tests use a synchronized durable-store double; Mongo persistence is covered separately. */
class UsageQuotaServiceTest {
    private record Event(String id, UsageQuotaService.Kind kind, String owner, long at,
                         long leaseUntil, boolean committed) {}

    private static final class MemoryStore implements UsageQuotaService.Store {
        private final Map<String, Event> events = new ConcurrentHashMap<>();
        private volatile boolean unavailable;

        @Override public synchronized UsageQuotaService.Reservation reserve(UsageQuotaService.Kind kind,
                String owner, int hourly, int daily, int global, long now) {
            if (unavailable) throw new IllegalStateException("MongoDB unavailable");
            prune(now);
            long shortWindow = kind == UsageQuotaService.Kind.PDF_UPLOAD || kind == UsageQuotaService.Kind.TRANSCRIBE || kind == UsageQuotaService.Kind.TRANSCRIBE_LIVE
                ? 60_000L : 3_600_000L;
            long dayStart = kind == UsageQuotaService.Kind.IMAGE ? midnight(now) : now - 86_400_000L;
            long ownerShort = events.values().stream().filter(e -> e.kind()==kind && e.owner().equals(owner)
                && e.at() >= now-shortWindow && active(e,now)).count();
            long ownerDay = events.values().stream().filter(e -> e.kind()==kind && e.owner().equals(owner)
                && e.at() >= dayStart && active(e,now)).count();
            long globalDay = events.values().stream().filter(e -> e.kind()==kind && e.owner().equals("global")
                && e.at() >= midnight(now) && active(e,now)).count();
            if (ownerShort >= hourly || (daily > 0 && ownerDay >= daily) || (global > 0 && globalDay >= global))
                throw new UsageQuotaService.QuotaExceededException(UsageQuotaService.quotaMessage(kind));
            UsageQuotaService.Reservation reservation = UsageQuotaService.newReservation(kind,owner);
            events.put(reservation.reservationId(),new Event(reservation.reservationId(),kind,owner,now,now+300_000L,false));
            if (kind == UsageQuotaService.Kind.IMAGE && global > 0) {
                String id="global:"+reservation.reservationId();
                events.put(id,new Event(id,kind,"global",now,now+300_000L,false));
            }
            return reservation;
        }

        @Override public synchronized void commit(UsageQuotaService.Reservation reservation,long now) {
            if (unavailable) throw new IllegalStateException("MongoDB unavailable");
            Event event=events.get(reservation.reservationId());
            if(event==null)throw new IllegalStateException("Reservation not found");
            events.put(event.id(),new Event(event.id(),event.kind(),event.owner(),event.at(),event.leaseUntil(),true));
            String globalId="global:"+reservation.reservationId();
            Event global=events.get(globalId);
            if(global!=null)events.put(globalId,new Event(global.id(),global.kind(),global.owner(),global.at(),global.leaseUntil(),true));
        }

        @Override public synchronized void release(UsageQuotaService.Reservation reservation,long now) {
            if (unavailable) throw new IllegalStateException("MongoDB unavailable");
            events.remove(reservation.reservationId());
            events.remove("global:"+reservation.reservationId());
        }

        @Override public synchronized long countToday(UsageQuotaService.Kind kind,String owner,long midnight,long now) {
            if (unavailable) throw new IllegalStateException("MongoDB unavailable");
            return events.values().stream().filter(e -> e.kind()==kind && e.owner().equals(owner)
                && e.at()>=midnight && active(e,now)
                && (kind != UsageQuotaService.Kind.PDF || e.committed())).count();
        }

        synchronized void simulateRestart() { /* a new service instance shares this store */ }
        private void prune(long now) {
            events.entrySet().removeIf(entry -> !entry.getValue().committed() && entry.getValue().leaseUntil() <= now);
            events.entrySet().removeIf(entry -> entry.getValue().committed() && now-entry.getValue().at() > 172_800_000L);
        }
        private static boolean active(Event event,long now) {
            return event.committed() || event.leaseUntil()>now;
        }
        private static long midnight(long now) {
            return Instant.ofEpochMilli(now).atZone(ZoneOffset.UTC).toLocalDate()
                .atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
        }
    }

    private static UsageQuotaService service(MemoryStore store,long now) {
        return new UsageQuotaService(store,Clock.fixed(Instant.ofEpochMilli(now),ZoneOffset.UTC));
    }

    @Test void twentyParallelReservationsAtLimitFiveAllowExactlyFive() throws Exception {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        ExecutorService pool=Executors.newFixedThreadPool(20);
        try {
            List<Future<Boolean>> calls=new ArrayList<>();
            for(int i=0;i<20;i++)calls.add(pool.submit(()->{
                try { service(store,now).reserve(UsageQuotaService.Kind.IMAGE,"parallel-owner",5,15,100);return true; }
                catch(UsageQuotaService.QuotaExceededException denied){return false;}
            }));
            long allowed=0;
            for(Future<Boolean> call:calls)if(call.get())allowed++;
            assertEquals(5,allowed);
        } finally {pool.shutdownNow();}
    }

    @Test void reservationSurvivesAServiceRestartOverTheSameStore() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService first=service(store,now);
        for(int i=0;i<5;i++)first.reserve(UsageQuotaService.Kind.IMAGE,"restart-owner",5,15,100);
        store.simulateRestart();
        UsageQuotaService restarted=service(store,now);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->restarted.reserve(UsageQuotaService.Kind.IMAGE,"restart-owner",5,15,100));
    }

    @Test void releaseAfterProviderFailureRestoresTheSlot() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService service=service(store,now);
        var reservation=service.reserve(UsageQuotaService.Kind.IMAGE,"release-owner",1,15,100);
        service.release(reservation);
        assertDoesNotThrow(()->service.reserve(UsageQuotaService.Kind.IMAGE,"release-owner",1,15,100));
    }

    @Test void hourlyAndDailyWindowsRollOver() {
        MemoryStore store=new MemoryStore();
        long hourNow=1_800_000_000_000L;
        service(store,hourNow).reserve(UsageQuotaService.Kind.TRANSCRIBE,"hour-owner",1,0,0);
        assertDoesNotThrow(()->service(store,hourNow+60_001L)
            .reserve(UsageQuotaService.Kind.TRANSCRIBE,"hour-owner",1,0,0));

        long beforeMidnight=Instant.parse("2026-12-15T23:59:30Z").toEpochMilli();
        service(store,beforeMidnight).reserve(UsageQuotaService.Kind.IMAGE,"day-owner",5,1,100);
        assertDoesNotThrow(()->service(store,beforeMidnight+60_001L)
            .reserve(UsageQuotaService.Kind.IMAGE,"day-owner",5,1,100));
    }

    @Test void pdfGenerationEnforcesTenPerHourAndThirtyPerRollingDay() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService hourly=service(store,now);
        for(int i=0;i<10;i++)hourly.reserve(UsageQuotaService.Kind.PDF,"pdf-hour-owner",10,30,0);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->hourly.reserve(UsageQuotaService.Kind.PDF,"pdf-hour-owner",10,30,0));
        for(int i=0;i<30;i++)service(store,now+i).reserve(UsageQuotaService.Kind.PDF,"pdf-day-owner",100,30,0);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->service(store,now+31).reserve(UsageQuotaService.Kind.PDF,"pdf-day-owner",100,30,0));
    }

    @Test void pdfUploadAndTranscriptionKeepTheirPerMinuteLimits() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService upload=service(store,now);
        for(int i=0;i<10;i++)upload.reserve(UsageQuotaService.Kind.PDF_UPLOAD,"upload-owner",10,0,0);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->upload.reserve(UsageQuotaService.Kind.PDF_UPLOAD,"upload-owner",10,0,0));
        UsageQuotaService transcription=service(store,now);
        for(int i=0;i<20;i++)transcription.reserve(UsageQuotaService.Kind.TRANSCRIBE,"audio-owner",20,0,0);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->transcription.reserve(UsageQuotaService.Kind.TRANSCRIBE,"audio-owner",20,0,0));
    }

    @Test void usagePanelCountsOnlyCommittedPdfReservations() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService quota=service(store,now);
        var pending=quota.reserve(UsageQuotaService.Kind.PDF,"usage-pdf-owner",10,30,0);
        assertEquals(0,quota.pdfsGeneratedToday("usage-pdf-owner"));
        quota.commit(pending);
        assertEquals(1,quota.pdfsGeneratedToday("usage-pdf-owner"));
    }

    @Test void imageHourlyWindowRollsOverAfterOneHour() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService before=service(store,now);
        for(int i=0;i<5;i++) {
            var reservation=before.reserve(UsageQuotaService.Kind.IMAGE,"hour-rollover",5,15,100);
            before.commit(reservation);
        }
        UsageQuotaService after=service(store,now+3_600_001L);
        assertDoesNotThrow(()->after.reserve(UsageQuotaService.Kind.IMAGE,"hour-rollover",5,15,100));
    }

    @Test void disabledMongoStoreFailsClosed() {
        UsageQuotaService quotas=new UsageQuotaService(MongoDatabaseService.disabled());
        IllegalStateException error=assertThrows(IllegalStateException.class,
            ()->quotas.reserve(UsageQuotaService.Kind.IMAGE,"mongo-down",5,15,100));
        assertTrue(error.getMessage().contains("temporarily unavailable"));
    }

    @Test void globalImageDailyCapIsSharedAcrossDifferentOwners() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        UsageQuotaService service=service(store,now);
        service.reserve(UsageQuotaService.Kind.IMAGE,"alice",5,15,1);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->service.reserve(UsageQuotaService.Kind.IMAGE,"bob",5,15,1));
    }

    @Test void liveTranscriptionQuotaFailsClosedWhenMongoIsUnavailable() {
        UsageQuotaService quotas = new UsageQuotaService(MongoDatabaseService.disabled());
        IllegalStateException error = assertThrows(IllegalStateException.class,
            () -> quotas.reserve(UsageQuotaService.Kind.TRANSCRIBE_LIVE, "live-mongo-down", 40, 0, 0));
        assertTrue(error.getMessage().contains("temporarily unavailable"));
    }

    @Test void databaseFailureDeniesTheActionWithTemporaryUnavailableMessage() {
        MemoryStore store=new MemoryStore();store.unavailable=true;
        IllegalStateException error=assertThrows(IllegalStateException.class,
            ()->service(store,1_800_000_000_000L).reserve(UsageQuotaService.Kind.IMAGE,"owner",5,15,100));
        assertTrue(error.getMessage().contains("temporarily unavailable"));
    }

    @Test void abandonedReservationsExpireAfterFiveMinutes() {
        MemoryStore store=new MemoryStore();long now=1_800_000_000_000L;
        service(store,now).reserve(UsageQuotaService.Kind.TRANSCRIBE,"lease-owner",1,0,0);
        assertDoesNotThrow(()->service(store,now+300_001L)
            .reserve(UsageQuotaService.Kind.TRANSCRIBE,"lease-owner",1,0,0));
    }
}
