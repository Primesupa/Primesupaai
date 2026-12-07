package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class ChatModeTest {
    @Test void onlyAllowlistedAmericanModeIsAccepted() {
        assertEquals("american", ChatServer.normalizeAssistantMode("american"));
        assertEquals("general", ChatServer.normalizeAssistantMode("general"));
        assertEquals("general", ChatServer.normalizeAssistantMode("unknown"));
        assertEquals("general", ChatServer.normalizeAssistantMode(""));
    }

    @Test void personaIsAddedOnlyForAmericanMode() {
        String base = "base system prompt";
        assertEquals(base, ChatServer.systemPromptForMode(base, "general"));
        assertEquals(base, ChatServer.systemPromptForMode(base, "invalid"));
        String american = ChatServer.systemPromptForMode(base, "american");
        assertTrue(american.startsWith(base));
        assertTrue(american.contains("relaxed, confident, friendly American friend"));
        assertTrue(american.contains("AMERICAN ERA PERSONA"));
        assertTrue(american.contains("You CAN create images with the generate_image tool"));
        assertTrue(american.contains("You CAN create images with the generate_image tool"));
        assertTrue(american.contains("Do not start every reply"));
        assertTrue(american.contains("blanket refusal to explain the term is not"));
        assertTrue(american.contains("same safety and accuracy standards as General assistant"));
    }
}
