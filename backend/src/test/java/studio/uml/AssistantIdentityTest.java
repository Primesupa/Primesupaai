package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AssistantIdentityTest {
    @Test
    void answersModelAndApiQuestionsWithFleurbyteEngineIdentity() {
        for (String question : new String[] {
            "what model are you", "which AI model powers you?", "what API do you use?",
            "what are you powered by", "are you Gemini?", "Do you run on ChatGPT?",
            "tell me what powers you"
        }) {
            String answer = AssistantIdentity.responseFor(question);
            assertNotNull(answer, question);
            assertTrue(answer.contains("Fleurbyte Engine"), question);
            assertFalse(answer.contains("Gemini API"), question);
        }
    }

    @Test
    void identifiesTheFleurbyteTeamAndPrimesupaName() {
        assertTrue(AssistantIdentity.responseFor("who created you").contains("Fleurbyte"));
        assertEquals("I'm Primesupa, your AI assistant.",
            AssistantIdentity.responseFor("what is your name"));
    }

    @Test
    void doesNotInterceptUnrelatedModelOrApiQuestions() {
        assertNull(AssistantIdentity.responseFor("what is an API"));
        assertNull(AssistantIdentity.responseFor("which machine learning model should I use"));
        assertNull(AssistantIdentity.responseFor("what is my name"));
    }
}
