package studio.uml;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Test-only store double. Production quota state is stored in MongoDB. */
final class TestUsageQuotaStore implements UsageQuotaService.Store {
    private record Event(UsageQuotaService.Kind kind,String owner,long createdAt,long leaseUntil,boolean committed) {}
    private final Map<String,Event> events=new ConcurrentHashMap<>();
    @Override public synchronized UsageQuotaService.Reservation reserve(UsageQuotaService.Kind kind,String owner,
            int shortLimit,int dailyLimit,int globalLimit,long now) {
        events.entrySet().removeIf(e->(!e.getValue().committed()&&e.getValue().leaseUntil()<=now)
            ||(e.getValue().committed()&&now-e.getValue().createdAt()>172_800_000L));
        long shortWindow=(kind==UsageQuotaService.Kind.PDF_UPLOAD||kind==UsageQuotaService.Kind.TRANSCRIBE||kind==UsageQuotaService.Kind.TRANSCRIBE_LIVE)?60_000L:3_600_000L;
        long dayStart=kind==UsageQuotaService.Kind.IMAGE?midnight(now):now-86_400_000L;
        long shortCount=events.values().stream().filter(e->e.kind()==kind&&e.owner().equals(owner)
            &&e.createdAt()>=now-shortWindow&&active(e,now)).count();
        long dailyCount=events.values().stream().filter(e->e.kind()==kind&&e.owner().equals(owner)
            &&e.createdAt()>=dayStart&&active(e,now)).count();
        long globalCount=events.values().stream().filter(e->e.kind()==kind&&e.owner().equals("global")
            &&e.createdAt()>=midnight(now)&&active(e,now)).count();
        if(shortCount>=shortLimit) {
            String message=kind==UsageQuotaService.Kind.IMAGE
                ? "You’ve reached your image limit for this hour. It resets in 60 minutes."
                : UsageQuotaService.quotaMessage(kind);
            throw new UsageQuotaService.QuotaExceededException(message);
        }
        if(dailyLimit>0&&dailyCount>=dailyLimit) {
            String message=kind==UsageQuotaService.Kind.IMAGE
                ? "You’ve reached your image limit for today. It resets at 00:00 UTC."
                : UsageQuotaService.quotaMessage(kind);
            throw new UsageQuotaService.QuotaExceededException(message);
        }
        if(globalLimit>0&&globalCount>=globalLimit)
            throw new UsageQuotaService.QuotaExceededException("Image creation is at its daily capacity. It resets at 00:00 UTC.");
        var reservation=UsageQuotaService.newReservation(kind,owner);
        events.put(reservation.reservationId(),new Event(kind,owner,now,now+300_000L,false));
        if(kind==UsageQuotaService.Kind.IMAGE&&globalLimit>0)
            events.put("global:"+reservation.reservationId(),new Event(kind,"global",now,now+300_000L,false));
        return reservation;
    }
    @Override public synchronized void commit(UsageQuotaService.Reservation r,long now) {
        Event e=events.get(r.reservationId());if(e==null)throw new IllegalStateException("Reservation not found");
        events.put(r.reservationId(),new Event(e.kind(),e.owner(),e.createdAt(),e.leaseUntil(),true));
        String id="global:"+r.reservationId();Event g=events.get(id);
        if(g!=null)events.put(id,new Event(g.kind(),g.owner(),g.createdAt(),g.leaseUntil(),true));
    }
    @Override public synchronized void release(UsageQuotaService.Reservation r,long now) {
        events.remove(r.reservationId());events.remove("global:"+r.reservationId());
    }
    @Override public synchronized long countToday(UsageQuotaService.Kind kind,String owner,long midnight,long now) {
        return events.values().stream().filter(e->e.kind()==kind&&e.owner().equals(owner)
            &&e.createdAt()>=midnight&&active(e,now)&&(kind!=UsageQuotaService.Kind.PDF||e.committed())).count();
    }
    private static boolean active(Event e,long now){return e.committed()||e.leaseUntil()>now;}
    private static long midnight(long now){return Instant.ofEpochMilli(now).atZone(ZoneOffset.UTC).toLocalDate()
        .atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();}
}
