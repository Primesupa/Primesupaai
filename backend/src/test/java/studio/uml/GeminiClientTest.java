package studio.uml;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class GeminiClientTest {
    @Test
    void reportsTheConfiguredGeminiModelWithoutExposingCredentials() {
        GeminiClient configured = new GeminiClient("test-key-not-used", "gemini-test-model");
        assertTrue(configured.isConfigured());
        assertEquals("gemini-test-model", configured.modelName());
    }

    @Test
    void usesTheExplicitGeminiDefaultAndFailsClosedWithoutAnApiKey() {
        GeminiClient unconfigured = new GeminiClient("", "");
        assertFalse(unconfigured.isConfigured());
        assertEquals("gemini-3.5-flash-lite", unconfigured.modelName());
        IllegalStateException error = assertThrows(IllegalStateException.class,
            () -> unconfigured.complete("", JsonNodeFactory.instance.arrayNode(), "hello", null,
                new AgentToolRegistry(new CalculatorTool(), new UnitConversionTool(), new WebResearchTool(""))));
        assertEquals("GEMINI_NOT_CONFIGURED", error.getMessage());
    }
}
