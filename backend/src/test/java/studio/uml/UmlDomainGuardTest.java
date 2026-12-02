package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UmlDomainGuardTest {
    private final UmlDomainGuard guard = new UmlDomainGuard();
    @Test void allowsUmlQuestions() {
        assertTrue(guard.isAllowed("Explain UML class diagrams and multiplicity."));
        assertTrue(guard.isAllowed("Créer un diagramme de séquence avec PlantUML"));
        assertTrue(guard.isAllowed("What is the difference between aggregation and composition?"));
    }
    @Test void rejectsUnrelatedQuestions() {
        assertFalse(guard.isAllowed("What is the weather today?"));
        assertFalse(guard.isAllowed("Write me a rap song."));
        assertFalse(guard.isAllowed(""));
        assertFalse(guard.isAllowed(null));
    }
}