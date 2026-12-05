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
        assertEquals(7, declarations.size());
        assertEquals("search_web", declarations.get(0).path("name").asText());
        assertEquals("calculate", declarations.get(1).path("name").asText());
        assertEquals("convert_units", declarations.get(2).path("name").asText());
        assertEquals("get_current_time", declarations.get(3).path("name").asText());
    }

    @Test void declaresStaticUmlValidationTool() {
        var declarations = registry.declarations().get(0).path("functionDeclarations");
        var validate = declarations.get(6);
        assertEquals("validate_uml", validate.path("name").asText());
        assertTrue(validate.path("parameters").path("properties").has("plantuml"));
    }

    @Test void validatesPlantUmlThroughTheCallableTool() {
        String plantuml = """
            @startuml
            actor User
            usecase "Open book" as Open
            usecase "Save changes" as Save
            Save ..> Open : <<extend>>
            @enduml
            """;
        var args = json.createObjectNode().put("plantuml", plantuml);
        var result = registry.execute("validate_uml", args);
        assertTrue(result.path("valid").asBoolean(), result.toString());
        assertTrue(result.path("errors").isArray());
    }
    @Test void declaresMemoryToolsForModelDecidedPersistence() {
        var declarations = registry.declarations().get(0).path("functionDeclarations");
        assertEquals("save_memory", declarations.get(4).path("name").asText());
        assertEquals("forget_memory", declarations.get(5).path("name").asText());
    }

    @Test void memoryFunctionSchemasDefineEveryRequiredProperty() {
        var declarations = registry.declarations().get(0).path("functionDeclarations");
        var save = declarations.get(4).path("parameters");
        assertTrue(save.path("properties").has("key"));
        assertTrue(save.path("properties").has("content"));
        assertEquals(2, save.path("required").size());
        assertTrue(save.path("properties").has(save.path("required").get(0).asText()));
        assertTrue(save.path("properties").has(save.path("required").get(1).asText()));

        var forget = declarations.get(5).path("parameters");
        assertTrue(forget.path("properties").has("query"));
        assertEquals("query", forget.path("required").get(0).asText());
    }

    @Test void memoryToolsRejectUnsignedUsers() throws Exception {
        var result = registry.execute("save_memory", json.readTree(
            "{\"key\":\"language\",\"content\":\"Prefers Java\"}"));
        assertTrue(result.path("error").asText().contains("signed-in accounts"));
    }

    @Test void memoryToolsRefusePasswordsAndPaymentSecrets() throws Exception {
        AgentToolRegistry signedInWithoutDatabase = new AgentToolRegistry(
            new CalculatorTool(), new UnitConversionTool(), new WebResearchTool(""),
            MongoDatabaseService.disabled(), "test-owner");
        for (String secret : java.util.List.of("My password is hunter2", "API key is sk-12345678901234567890",
            "Card number 4111 1111 1111 1111")) {
            var args = json.createObjectNode().put("key", "private fact").put("content", secret);
            var result = signedInWithoutDatabase.execute("save_memory", args);
            assertTrue(result.path("error").asText().contains("can't save"), secret);
        }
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
