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
        assertEquals(VersionService.identity(),
            AssistantIdentity.responseFor("what is your name"));
        assertEquals(VersionService.identity(), AssistantIdentity.responseFor("who are you?"));
        assertEquals(VersionService.identity(), AssistantIdentity.responseFor("what version are you?"));
        assertTrue(AssistantIdentity.responseFor("who is Fleurbyte").contains("founded by Belkacemi Ayoub Abdelillah in 2026"));
        assertTrue(AssistantIdentity.responseFor("who founded Fleurbyte").contains("Belkacemi Ayoub Abdelillah"));
        assertTrue(AssistantIdentity.responseFor("tell me about the Fleurbyte team").contains("true nature of the universe"));
    }

    @Test
    void doesNotInterceptUnrelatedModelOrApiQuestions() {
        assertNull(AssistantIdentity.responseFor("what is an API"));
        assertNull(AssistantIdentity.responseFor("which machine learning model should I use"));
        assertNull(AssistantIdentity.responseFor("what is my name"));
        assertNull(AssistantIdentity.responseFor("What are you seeing on my screen right now?"));
        assertNull(AssistantIdentity.responseFor("what are you doing"));
        assertNotNull(AssistantIdentity.responseFor("what are you?"));
    }
}
