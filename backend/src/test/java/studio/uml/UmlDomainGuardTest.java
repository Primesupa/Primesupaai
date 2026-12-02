package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UmlDomainGuardTest {
    private final UmlDomainGuard guard = new UmlDomainGuard();

    @Test void allowsUmlQuestionsInEnglishAndFrench() {
        assertTrue(guard.isAllowed("Explain UML class diagrams and multiplicity."));
        assertTrue(guard.isAllowed("Créer un diagramme de séquence avec PlantUML"));
        assertTrue(guard.isAllowed("What is the difference between aggregation and composition?"));
        assertTrue(guard.isAllowed("Explique la généralisation et les acteurs d'un diagramme de cas d'utilisation."));
    }

    @Test void rejectsUnrelatedQuestions() {
        assertFalse(guard.isAllowed("What is the weather today?"));
        assertFalse(guard.isAllowed("Write me a rap song."));
        assertFalse(guard.isAllowed("Recommend a gaming laptop."));
        assertFalse(guard.isAllowed("How do I cook pasta?"));
        assertFalse(guard.isAllowed("classical music recommendations"));
        assertFalse(guard.isAllowed(""));
        assertFalse(guard.isAllowed(null));
    }
}
