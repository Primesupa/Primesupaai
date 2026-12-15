package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UmlDomainGuardTest {
    private final UmlDomainGuard guard = new UmlDomainGuard();

    @Test void acceptsGeneralQuestionsAndUmlQuestions() {
        assertTrue(guard.isAllowed("hi"));
        assertTrue(guard.isAllowed("PRIMESUPA"));
        assertTrue(guard.isAllowed("what is 1 + 3"));
        assertTrue(guard.isAllowed("what is a diagram"));
        assertTrue(guard.isAllowed("what is the weather today"));
        assertTrue(guard.isAllowed("Explain UML class diagrams and multiplicity."));
        assertTrue(guard.isAllowed("Create a sequence diagram with PlantUML"));
    }

    @Test void rejectsOnlyMissingMessages() {
        assertFalse(guard.isAllowed(""));
        assertFalse(guard.isAllowed("   "));
        assertFalse(guard.isAllowed(null));
    }
}
