package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ImageUsageCounterTest {
    @Test
    void dailyImageUsageReflectsReservationsAndUtcDayReset() {
        ImageGenerationService.resetLimitsForTests();
        ImageGenerationService service = new ImageGenerationService("", "", "100", null, null, image -> {});
        long day = java.time.Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();
        service.reserve("usage-user", day);
        service.reserve("usage-user", day + 1000);
        assertEquals(2, service.imagesUsedToday("usage-user", day + 2000));
        assertEquals(0, service.imagesUsedToday("usage-user", day + 24L * 60L * 60L * 1000L));
        ImageGenerationService.resetLimitsForTests();
    }
}
