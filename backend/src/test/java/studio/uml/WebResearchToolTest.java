package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class WebResearchToolTest {
    @Test void reportsMissingProviderConfigurationWithoutCallingNetwork() {
        WebResearchTool tool = new WebResearchTool("");
        assertFalse(tool.isConfigured());
        IllegalStateException error = assertThrows(IllegalStateException.class,
            () -> tool.research("latest Java release"));
        assertTrue(error.getMessage().startsWith("WEB_RESEARCH_NOT_CONFIGURED:"));
    }

    @Test void acceptsConfiguredKeyWithoutExposingIt() {
        WebResearchTool tool = new WebResearchTool("tvly-test-key");
        assertTrue(tool.isConfigured());
        assertFalse(tool.toString().contains("tvly-test-key"));
    }
}
