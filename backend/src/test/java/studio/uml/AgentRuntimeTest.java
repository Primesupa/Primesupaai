package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

class AgentRuntimeTest {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final PluginManager manager = new PluginManager(PluginCatalog.shared(), new PluginManager.MemoryStore());
    private final AgentRuntime runtime = new AgentRuntime(manager);

    @Test void americanEraIsGone() throws Exception {
        assertEquals("general", ChatServer.normalizeAssistantMode("american"));
        String source = Files.readString(Path.of("src/main/java/studio/uml/ChatServer.java"));
        assertFalse(source.toLowerCase().contains("american era"));
        assertFalse(source.contains("AMERICAN_ERA_PROMPT"));
    }

    @Test void catalogHasSixBuiltInAgentsAndReviewedEccItems() {
        PluginCatalog catalog = PluginCatalog.shared();
        for (String id : PluginCatalog.AGENT_IDS) {
            PluginCatalog.Item item = catalog.find("agent:" + id).orElseThrow();
            assertTrue(item.builtin());
            assertFalse(catalog.primary(id).perspective().isBlank());
        }
        long skills = catalog.items().stream().filter(i -> "skill".equals(i.kind())).count();
        long specialists = catalog.items().stream().filter(i -> "specialist".equals(i.kind())).count();
        assertTrue(skills >= 40 && specialists >= 15, "ECC import is present");
        PluginCatalog.Item review = catalog.find("skill:security-review").orElseThrow();
        assertEquals("MIT", review.license());
        assertFalse(catalog.content(review).isBlank());
        assertFalse(catalog.content(review).toLowerCase().contains("<script"));
    }

    @Test void installPersistsAndUninstallRemoves() {
        PluginManager.Store store = new PluginManager.MemoryStore();
        PluginManager m = new PluginManager(PluginCatalog.shared(), store);
        assertFalse(m.load("u1").isInstalled(PluginCatalog.shared().find("skill:git-workflow").orElseThrow()));
        m.apply("u1", "install", "skill:git-workflow", "");
        PluginManager reloaded = new PluginManager(PluginCatalog.shared(), store);
        assertTrue(reloaded.load("u1").isEnabled(PluginCatalog.shared().find("skill:git-workflow").orElseThrow()));
        m.apply("u1", "disable", "skill:git-workflow", "");
        assertFalse(new PluginManager(PluginCatalog.shared(), store).load("u1").isEnabled(PluginCatalog.shared().find("skill:git-workflow").orElseThrow()));
        m.apply("u1", "uninstall", "skill:git-workflow", "");
        assertFalse(new PluginManager(PluginCatalog.shared(), store).load("u1").isInstalled(PluginCatalog.shared().find("skill:git-workflow").orElseThrow()));
        assertThrows(IllegalArgumentException.class, () -> m.apply("u1", "uninstall", "agent:coding", ""));
        assertThrows(IllegalArgumentException.class, () -> m.apply(null, "install", "skill:git-workflow", ""));
    }

    @Test void lastAgentCannotBeSwitchedOff() {
        PluginManager m = new PluginManager(PluginCatalog.shared(), new PluginManager.MemoryStore());
        for (String id : List.of("research", "coding", "computer", "planning", "security")) m.apply("u", "disable", "agent:" + id, "");
        assertThrows(IllegalArgumentException.class, () -> m.apply("u", "disable", "agent:creative", ""));
    }

    @Test void disabledToolIsRemovedFromTheModelToolList() {
        PluginManager m = new PluginManager(PluginCatalog.shared(), new PluginManager.MemoryStore());
        m.apply("u", "disable", "tool:web-search", "");
        AgentToolRegistry tools = new AgentToolRegistry(new CalculatorTool(), new UnitConversionTool(), null);
        tools.disableFunctions(m.disabledFunctions(m.load("u")));
        String names = tools.declarations().toString();
        assertFalse(names.contains("search_web"));
        assertTrue(names.contains("calculate"));
        assertTrue(tools.execute("search_web", JSON.createObjectNode()).has("error"));
    }

    @Test void manualSelectionIgnoresTheRouterAndShapesThePrompt() {
        PluginManager.State state = manager.load("u");
        AgentRuntime.Plan plan = runtime.plan("coding", "What laptop should I buy?", "", state,
            (s, u) -> { throw new AssertionError("router must not run for a manual choice"); });
        assertEquals("coding", plan.lead());
        assertFalse(plan.routedByAuto());
        String prompt = runtime.systemPrompt("BASE", plan, state);
        assertTrue(prompt.contains("ACTIVE AGENT: Coding Agent"));
        assertTrue(prompt.contains("Never refuse a question just because it is outside your specialty"));
    }

    @Test void autoRoutesByTheRoutersDecisionEachTime() {
        PluginManager.State state = manager.load("u");
        AgentRuntime.Plan first = runtime.plan("auto", "build me a site", "", state, (s, u) -> "{\"agents\":[\"coding\"],\"reason\":\"build\"}");
        AgentRuntime.Plan second = runtime.plan("auto", "check it for holes", "", state, (s, u) -> "```json\n{\"agents\":[\"security\"]}\n```");
        AgentRuntime.Plan chat = runtime.plan("auto", "hi", "", state, (s, u) -> "{\"agents\":[]}");
        assertEquals("coding", first.lead());
        assertEquals("security", second.lead());
        assertNull(chat.lead());
        assertTrue(runtime.systemPrompt("BASE", chat, state).contains("general Primesupa assistant"));
    }

    @Test void routerFailureFallsBackToThePlainAssistant() {
        PluginManager.State state = manager.load("u");
        AgentRuntime.Plan plan = runtime.plan("auto", "anything", "", state, (s, u) -> { throw new IllegalStateException("down"); });
        assertNull(plan.lead());
        assertTrue(plan.fallback());
    }

    @Test void routerIgnoresUnknownAndDisabledAgentsAndCapsTheList() {
        AgentRouter.Decision d = AgentRouter.parse("{\"agents\":[\"coding\",\"wizard\",\"research\",\"security\",\"creative\"]}", List.of("coding", "research", "security"));
        assertEquals(List.of("coding", "research", "security"), d.agents());
        assertTrue(d.coordinate());
        assertTrue(AgentRouter.parse("not json", List.of("coding")).fallback());
    }

    @Test void multiAgentRequestsAreCoordinatedByPlanningAndDelegated() throws Exception {
        PluginManager.State state = manager.load("u");
        AgentRuntime.Plan plan = runtime.plan("auto", "secure shop", "", state, (s, u) -> "{\"agents\":[\"coding\",\"security\"]}");
        assertEquals("planning", plan.lead());
        assertTrue(plan.coordinate());
        assertEquals(List.of("coding", "security"), plan.delegates());
        List<String> prompts = new java.util.ArrayList<>();
        AgentRuntime.Session session = runtime.session(plan, state, "BASE", (system, task, extra) -> { prompts.add(system); return "done: " + task; }, 0);
        assertTrue(session.declarations().toString().contains("delegate_to_agent"));
        JsonNode ok = session.execute("delegate_to_agent", JSON.readTree("{\"agent\":\"coding\",\"task\":\"build it\"}"));
        assertEquals("done: build it", ok.path("answer").asText());
        assertTrue(prompts.get(0).contains("ACTIVE AGENT: Coding Agent"));
        assertTrue(session.execute("delegate_to_agent", JSON.readTree("{\"agent\":\"creative\",\"task\":\"x\"}")).has("error"));
        assertEquals(List.of("coding"), JSON.convertValue(session.summary().path("agents"), List.class));
    }

    @Test void onlyEnabledSkillsOfTheActiveAgentCanBeLoaded() throws Exception {
        PluginManager.State state = manager.load("u");
        AgentRuntime.Plan plan = runtime.plan("security", "audit", "", state, null);
        AgentRuntime.Session session = runtime.session(plan, state, "BASE", null, 0);
        assertFalse(session.execute("load_skill", JSON.readTree("{\"skill_id\":\"skill:security-review\"}")).path("content").asText().isBlank());
        assertTrue(session.execute("load_skill", JSON.readTree("{\"skill_id\":\"skill:git-workflow\"}")).has("error"));
        assertTrue(session.summary().path("skills").toString().contains("Security Review"));
    }
}
