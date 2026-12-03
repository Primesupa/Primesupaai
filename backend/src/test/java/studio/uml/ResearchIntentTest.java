package studio.uml;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ResearchIntentTest {
    private final ResearchIntent intent = new ResearchIntent();
    private final ObjectMapper json = new ObjectMapper();

    @Test void detectsExplicitResearchAndFreshnessRequests() {
        assertTrue(intent.shouldResearch("Research the best Java frameworks", null));
        assertTrue(intent.shouldResearch("Search the web for current EU AI rules", null));
        assertTrue(intent.shouldResearch("What is the latest Java LTS version?", null));
        assertTrue(intent.shouldResearch("Who won the election today?", null));
        assertTrue(intent.shouldResearch("What are the current EU AI rules?", null));
    }

    @Test void doesNotSearchForStableGeneralQuestions() {
        assertFalse(intent.shouldResearch("Explain object-oriented programming", null));
        assertFalse(intent.shouldResearch("Create a class diagram for a PC and a user", null));
        assertFalse(intent.shouldResearch("How are you?", null));
    }

    @Test void keepsShortFollowUpsGroundedInPriorResearch() throws Exception {
        var history = json.readTree("[{\"role\":\"assistant\",\"content\":\"Research summary\\nSources\\nhttps://example.com\"}]");
        assertFalse(intent.shouldResearch("Compare those sources", history));
    }
}
