package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class WebResearchToolTest {
    @Test void enablesKeylessSearchWithoutAnApiKey() {
        WebResearchTool tool = new WebResearchTool("");
        assertTrue(tool.isConfigured());
        assertEquals("keyless", tool.accessMode());
    }

    @Test void prefersAuthenticatedModeWhenAKeyIsProvided() {
        WebResearchTool tool = new WebResearchTool("tvly-test-key");
        assertTrue(tool.isConfigured());
        assertEquals("authenticated", tool.accessMode());
        assertFalse(tool.toString().contains("tvly-test-key"));
    }
}
