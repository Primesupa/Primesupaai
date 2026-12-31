package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Per-account extension state: what is installed, what is switched off, and each agent's custom instructions.
 * Every change goes through the store, so it survives restarts. The agent runtime reads the same state.
 */
final class PluginManager {
    private static final ObjectMapper JSON = new ObjectMapper();
    static final int MAX_INSTRUCTIONS = 600;

    /** Where the state lives. Production keeps it on the account record. */
    interface Store {
        String load(String ownerId);
        void save(String ownerId, String json);
    }

    static final class MemoryStore implements Store {
        private final Map<String, String> values = new java.util.concurrent.ConcurrentHashMap<>();
        @Override public String load(String ownerId) { return values.get(ownerId); }
        @Override public void save(String ownerId, String json) { values.put(ownerId, json); }
    }

    /** One account's resolved state. */
    static final class State {
        final Set<String> installed = new LinkedHashSet<>();
        final Set<String> off = new LinkedHashSet<>();
        final Map<String, String> instructions = new LinkedHashMap<>();

        boolean isInstalled(PluginCatalog.Item item) { return item.builtin() || installed.contains(item.id()); }
        boolean isEnabled(PluginCatalog.Item item) { return isInstalled(item) && !off.contains(item.id()); }

        ObjectNode toJson() {
            ObjectNode node = JSON.createObjectNode().put("v", 1);
            ArrayNode in = node.putArray("installed");
            installed.forEach(in::add);
            ArrayNode disabled = node.putArray("off");
            off.forEach(disabled::add);
            ObjectNode config = node.putObject("config");
            instructions.forEach((id, text) -> config.putObject(id).put("instructions", text));
            return node;
        }
    }

    private final PluginCatalog catalog;
    private final Store store;

    PluginManager(PluginCatalog catalog, Store store) {
        this.catalog = catalog;
        this.store = store;
    }

    PluginCatalog catalog() { return catalog; }

    /** Loads an account's state. A first-time account starts with the recommended ECC set already installed. */
    synchronized State load(String ownerId) {
        State state = new State();
        String raw = ownerId == null || ownerId.isBlank() ? null : store.load(ownerId);
        if (raw == null || raw.isBlank()) {
            for (PluginCatalog.Item item : catalog.items()) if (!item.builtin() && item.defaultInstalled()) state.installed.add(item.id());
            return state;
        }
        try {
            JsonNode node = JSON.readTree(raw);
            for (JsonNode id : node.path("installed")) {
                PluginCatalog.Item item = catalog.find(id.asText()).orElse(null);
                if (item != null && !item.builtin()) state.installed.add(item.id());
            }
            for (JsonNode id : node.path("off")) {
                PluginCatalog.Item item = catalog.find(id.asText()).orElse(null);
                if (item != null && state.isInstalled(item)) state.off.add(item.id());
            }
            node.path("config").fields().forEachRemaining(entry -> {
                PluginCatalog.Item item = catalog.find(entry.getKey()).orElse(null);
                String text = cleanInstructions(entry.getValue().path("instructions").asText(""));
                if (item != null && "agent".equals(item.kind()) && !text.isEmpty()) state.instructions.put(item.id(), text);
            });
        } catch (Exception unreadable) {
            // A damaged record must never take chat offline: fall back to the defaults.
            State defaults = new State();
            for (PluginCatalog.Item item : catalog.items()) if (!item.builtin() && item.defaultInstalled()) defaults.installed.add(item.id());
            return defaults;
        }
        return state;
    }

    /** Applies install, uninstall, enable, disable or configure, saves the result, and returns the new state. */
    synchronized State apply(String ownerId, String action, String id, String instructions) {
        if (ownerId == null || ownerId.isBlank()) throw new IllegalArgumentException("Sign in to manage plugins.");
        PluginCatalog.Item item = catalog.find(id).orElseThrow(() -> new IllegalArgumentException("Unknown plugin."));
        State state = load(ownerId);
        switch (action == null ? "" : action) {
            case "install" -> {
                if (item.builtin()) throw new IllegalArgumentException("This one is built in.");
                state.installed.add(item.id());
                state.off.remove(item.id());
            }
            case "uninstall" -> {
                if (item.builtin()) throw new IllegalArgumentException("Built-in items cannot be uninstalled. You can turn them off instead.");
                state.installed.remove(item.id());
                state.off.remove(item.id());
            }
            case "enable" -> {
                if (!state.isInstalled(item)) throw new IllegalArgumentException("Install it first.");
                state.off.remove(item.id());
            }
            case "disable" -> {
                if (!state.isInstalled(item)) throw new IllegalArgumentException("It is not installed.");
                if ("agent".equals(item.kind()) && enabledAgents(state).size() <= 1 && state.isEnabled(item))
                    throw new IllegalArgumentException("Keep at least one agent turned on.");
                state.off.add(item.id());
            }
            case "configure" -> {
                if (!"agent".equals(item.kind())) throw new IllegalArgumentException("This item has no settings.");
                String text = cleanInstructions(instructions);
                if (text.isEmpty()) state.instructions.remove(item.id()); else state.instructions.put(item.id(), text);
            }
            default -> throw new IllegalArgumentException("Unknown action.");
        }
        store.save(ownerId, state.toJson().toString());
        return state;
    }

    static String cleanInstructions(String raw) {
        if (raw == null) return "";
        String text = raw.replaceAll("[\\p{Cntrl}&&[^\\n\\t]]", "").strip();
        return text.length() > MAX_INSTRUCTIONS ? text.substring(0, MAX_INSTRUCTIONS) : text;
    }

    List<String> enabledAgents(State state) {
        List<String> ids = new ArrayList<>();
        for (String agent : PluginCatalog.AGENT_IDS) {
            PluginCatalog.Item item = catalog.find(PluginCatalog.agentItemId(agent)).orElse(null);
            if (item != null && state.isEnabled(item)) ids.add(agent);
        }
        return ids;
    }

    /** Enabled ECC skills (kind skill) or specialists (kind specialist) that belong to one agent. */
    List<PluginCatalog.Item> enabled(State state, String agent, String kind) {
        List<PluginCatalog.Item> out = new ArrayList<>();
        for (PluginCatalog.Item item : catalog.items())
            if (kind.equals(item.kind()) && agent.equals(item.agent()) && state.isEnabled(item)) out.add(item);
        return out;
    }

    /** Names of model functions that must not be offered, because the matching tool is off. */
    Set<String> disabledFunctions(State state) {
        Set<String> out = new LinkedHashSet<>();
        for (PluginCatalog.Item item : catalog.items())
            if ("tool".equals(item.kind()) && !state.isEnabled(item)) out.addAll(PluginCatalog.toolFunctionsFor(item.id()));
        return out;
    }

    boolean supacactusEnabled(State state) {
        return catalog.find("tool:supacactus").map(state::isEnabled).orElse(false);
    }

    /** The full Plugins listing for one account. */
    ObjectNode describe(String ownerId) {
        State state = load(ownerId);
        ObjectNode out = JSON.createObjectNode().put("signedIn", ownerId != null && !ownerId.isBlank());
        ArrayNode items = out.putArray("items");
        for (PluginCatalog.Item item : catalog.items()) {
            ObjectNode row = items.addObject();
            row.put("id", item.id()).put("kind", item.kind()).put("name", item.name())
                .put("description", item.description()).put("category", item.category())
                .put("source", item.source()).put("license", item.license()).put("version", item.version())
                .put("builtin", item.builtin()).put("installed", state.isInstalled(item)).put("enabled", state.isEnabled(item));
            if (item.agent() != null) row.put("agent", item.agent());
            ArrayNode permissions = row.putArray("permissions");
            item.permissions().forEach(permissions::add);
            if ("agent".equals(item.kind())) {
                row.put("instructions", state.instructions.getOrDefault(item.id(), ""));
                PluginCatalog.Primary primary = catalog.primary(item.agent());
                row.put("skills", enabled(state, item.agent(), "skill").size());
                row.put("specialists", enabled(state, item.agent(), "specialist").size());
                if (primary != null) row.put("icon", primary.icon());
            }
        }
        ArrayNode agents = out.putArray("agents");
        for (String id : enabledAgents(state)) {
            PluginCatalog.Primary p = catalog.primary(id);
            agents.addObject().put("id", p.id()).put("name", p.name()).put("tagline", p.tagline()).put("icon", p.icon());
        }
        return out;
    }
}
