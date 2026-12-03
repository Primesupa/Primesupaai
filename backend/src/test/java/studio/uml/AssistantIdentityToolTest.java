package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AssistantIdentityToolTest {
    private final AssistantIdentityTool identity = new AssistantIdentityTool();

    @Test void identifiesSupacactusAsCreatorAndOwner() {
        assertTrue(identity.answer("Who is your creator?").orElseThrow().contains("Supacactus"));
        assertTrue(identity.answer("who owns you").orElseThrow().contains("Supacactus"));
        assertTrue(identity.answer("Who made Primesupa?").orElseThrow().contains("Supacactus"));
        assertTrue(identity.answer("What is your creator name?").orElseThrow().contains("Supacactus"));
    }

    @Test void ignoresUnrelatedQuestions() {
        assertTrue(identity.answer("What is UML?").isEmpty());
        assertTrue(identity.answer("Hello").isEmpty());
    }
}
