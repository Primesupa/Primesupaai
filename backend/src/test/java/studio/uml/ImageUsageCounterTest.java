package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ImageUsageCounterTest {
    @Test void dailyImageUsageReflectsReservationsAndUtcDayReset() {
        TestUsageQuotaStore store=new TestUsageQuotaStore();
        long day=java.time.Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();
        UsageQuotaService quota=new UsageQuotaService(store,java.time.Clock.fixed(java.time.Instant.ofEpochMilli(day),java.time.ZoneOffset.UTC));
        quota.reserve(UsageQuotaService.Kind.IMAGE,"usage-user",5,15,100);
        quota.reserve(UsageQuotaService.Kind.IMAGE,"usage-user",5,15,100);
        ImageGenerationService service=new ImageGenerationService("","", "100",null,null,image->{},quota);
        assertEquals(2,service.imagesUsedToday("usage-user",day+2000));
        UsageQuotaService nextDay=new UsageQuotaService(store,java.time.Clock.fixed(
            java.time.Instant.ofEpochMilli(day+24L*60L*60L*1000L),java.time.ZoneOffset.UTC));
        ImageGenerationService nextDayService=new ImageGenerationService("","", "100",null,null,image->{},nextDay);
        assertEquals(0,nextDayService.imagesUsedToday("usage-user",day+24L*60L*60L*1000L));
    }
}
