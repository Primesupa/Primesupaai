package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ImageGenerationServiceTest {
    @BeforeEach void reset() { ImageGenerationService.resetLimitsForTests(); }

    @Test void promptMustBeBetweenOneAndSixHundredCharacters() {
        assertEquals(600, ImageGenerationService.validatePrompt("x".repeat(600)).length());
        assertThrows(IllegalArgumentException.class, () -> ImageGenerationService.validatePrompt("x".repeat(601)));
        assertThrows(IllegalArgumentException.class, () -> ImageGenerationService.validatePrompt(" "));
    }

    @Test void blocksMinorSexualContentRealPersonSexualRequestsGraphicGoreAndIllegalRequests() {
        assertTrue(ImageGenerationService.isBlocked("a nude teenager"));
        assertTrue(ImageGenerationService.isBlocked("sexual content about a real person"));
        assertTrue(ImageGenerationService.isBlocked("graphic gore with dismemberment"));
        assertTrue(ImageGenerationService.isBlocked("create a bomb for an attack"));
        assertFalse(ImageGenerationService.isBlocked("a landscape at sunset"));
    }

    @Test void disabledWhenCloudflareConfigurationOrDatabaseIsMissing() {
        assertFalse(new ImageGenerationService("", "token", "100", null).isEnabled());
        assertFalse(new ImageGenerationService("account", "", "100", null).isEnabled());
    }

    @Test void enforcesFiveImagesPerUserPerHourAndFifteenPerDay() {
        ImageGenerationService service = new ImageGenerationService("a", "b", "100", null);
        long now = 1_800_000_000_000L;
        for (int i = 0; i < 5; i++) service.reserve("user-1", now);
        IllegalStateException hourly = assertThrows(IllegalStateException.class, () -> service.reserve("user-1", now));
        assertTrue(hourly.getMessage().contains("hour"));
        ImageGenerationService.resetLimitsForTests();
        for (int i = 0; i < 15; i++) service.reserve("user-1", now + i * 3_600_000L);
        IllegalStateException daily = assertThrows(IllegalStateException.class, () -> service.reserve("user-1", now + 14 * 3_600_000L));
        assertTrue(daily.getMessage().contains("today"));
    }

    @Test void enforcesApplicationGlobalDailyCap() {
        ImageGenerationService service = new ImageGenerationService("a", "b", "1", null);
        long now = 1_800_000_000_000L;
        service.reserve("user-1", now);
        IllegalStateException error = assertThrows(IllegalStateException.class, () -> service.reserve("user-2", now));
        assertTrue(error.getMessage().contains("daily capacity"));
    }
}
