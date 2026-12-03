package studio.uml;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AgentToolRegistryTest {
    private final ObjectMapper json = new ObjectMapper();
    private final AgentToolRegistry registry = new AgentToolRegistry(
        new CalculatorTool(), new UnitConversionTool(), new WebResearchTool(""));

    @Test void exposesOnlyTheApprovedGeminiFunctions() {
        var declarations = registry.declarations().get(0).path("functionDeclarations");
        assertEquals(4, declarations.size());
        assertEquals("search_web", declarations.get(0).path("name").asText());
        assertEquals("calculate", declarations.get(1).path("name").asText());
        assertEquals("convert_units", declarations.get(2).path("name").asText());
        assertEquals("get_current_time", declarations.get(3).path("name").asText());
    }

    @Test void executesStructuredCalculatorCalls() throws Exception {
        var result = registry.execute("calculate", json.readTree("{\"expression\":\"(12 * 3) + 4\"}"));
        assertEquals("40", result.path("result").asText());
        assertFalse(result.has("error"));
    }

    @Test void executesStructuredUnitConversionCalls() throws Exception {
        var result = registry.execute("convert_units", json.readTree("{\"request\":\"12 km to miles\"}"));
        assertTrue(result.path("result").asText().contains("7.456"));
        assertFalse(result.has("error"));
    }

    @Test void rejectsUnknownFunctionsInsteadOfExecutingThem() {
        var result = registry.execute("run_shell_command", json.createObjectNode());
        assertTrue(result.has("error"));
    }

    @Test void validatesRequiredToolArguments() {
        var result = registry.execute("search_web", json.createObjectNode());
        assertTrue(result.has("error"));
    }
}
