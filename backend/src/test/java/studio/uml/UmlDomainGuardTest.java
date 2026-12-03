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
        assertTrue(guard.isAllowed("Explain inheritance in object-oriented programming."));
    }

    @Test void allowsSimpleGreetingsButKeepsUnrelatedQuestionsBlocked() {
        assertTrue(guard.isAllowed("hi"));
        assertTrue(guard.isAllowed("Hello!"));
        assertTrue(guard.isAllowed("good morning"));\n        assertTrue(guard.isAllowed("PRIMESUPA"));\n        assertTrue(guard.isAllowed("who are you?"));\n        assertTrue(guard.isAllowed("what is a class?"));\n        assertTrue(guard.isAllowed("what is an object?"));\n        assertTrue(guard.isAllowed("what is aggregation?"));
        assertFalse(guard.isAllowed("what is the weather today?"));
    }

    @Test void rejectsUnrelatedAndAmbiguousQuestions() {
        assertFalse(guard.isAllowed("What is the weather today?"));
        assertFalse(guard.isAllowed("Write me a rap song."));
        assertFalse(guard.isAllowed("Recommend a gaming laptop."));
        assertFalse(guard.isAllowed("How do I cook pasta?"));
        assertFalse(guard.isAllowed("classical music recommendations"));
        assertFalse(guard.isAllowed("What is the composition of water?"));
        assertFalse(guard.isAllowed("Who is the best actor?"));
        assertFalse(guard.isAllowed(""));
        assertFalse(guard.isAllowed(null));
    }
}
