package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Auto mode: a short model call that reads the user's intent and picks the specialist(s). No keyword tables. */
final class AgentRouter {
    private static final ObjectMapper JSON = new ObjectMapper();
    static final int MAX_AGENTS = 3;

    interface Llm { String call(String system, String user) throws Exception; }

    /** agents is empty when a plain assistant answer is best. coordinate means Planning merges several specialists. */
    record Decision(List<String> agents, boolean coordinate, String reason, boolean fallback) {
        static Decision none(String reason, boolean fallback) { return new Decision(List.of(), false, reason, fallback); }
    }

    static String prompt(List<String> enabled) {
        StringBuilder sb = new StringBuilder("""
            You route requests for the Primesupa assistant. Decide which specialist agents should handle the user's latest message.
            Judge what the person is trying to get done, not which words appear. Mentioning "research" or "code" does not decide it.
            Specialists:
            - research: investigate, compare sources, look things up, analyse information, read documentation
            - coding: build, change, debug or review software, git, architecture, databases
            - computer: operate the user's Windows computer, apps, browser, files or terminal
            - planning: organise a complex goal into milestones, steps or a workflow
            - security: review risks, vulnerabilities, permissions, secure design
            - creative: images, logos, UI/UX and visual design, branding, writing and content
            Rules:
            - Greetings, small talk and ordinary questions that need no specialist: return an empty list.
            - One clear specialty: return exactly that one.
            - A request that genuinely needs two or three specialties (for example build a site and research its competitors): return them all and set coordinate to true.
            - Never choose more agents than the task needs.
            Reply with JSON only: {"agents":["coding"],"coordinate":false,"reason":"short phrase"}
            Allowed agent ids right now: """);
        sb.append(String.join(", ", enabled)).append('.');
        return sb.toString();
    }

    static Decision route(Llm llm, String message, String recentUserContext, List<String> enabled) {
        if (enabled.isEmpty()) return Decision.none("no agents on", true);
        String user = (recentUserContext == null || recentUserContext.isBlank() ? "" : "Earlier in this chat: " + recentUserContext + "\n\n")
            + "Latest message: " + (message.length() > 2000 ? message.substring(0, 2000) : message);
        try {
            return parse(llm.call(prompt(enabled), user), enabled);
        } catch (Exception failure) {
            // A router failure must never block the answer: fall back to the plain assistant.
            return Decision.none("router unavailable", true);
        }
    }

    static Decision parse(String raw, List<String> enabled) {
        if (raw == null) return Decision.none("empty router reply", true);
        int start = raw.indexOf('{'), end = raw.lastIndexOf('}');
        if (start < 0 || end <= start) return Decision.none("unreadable router reply", true);
        try {
            JsonNode node = JSON.readTree(raw.substring(start, end + 1));
            Set<String> picked = new LinkedHashSet<>();
            for (JsonNode id : node.path("agents")) {
                String value = id.asText("").strip().toLowerCase(java.util.Locale.ROOT);
                if (enabled.contains(value) && picked.size() < MAX_AGENTS) picked.add(value);
            }
            String reason = node.path("reason").asText("");
            reason = reason.length() > 120 ? reason.substring(0, 120) : reason;
            List<String> agents = new ArrayList<>(picked);
            boolean coordinate = agents.size() > 1;
            return new Decision(agents, coordinate, reason, false);
        } catch (Exception bad) {
            return Decision.none("unreadable router reply", true);
        }
    }
}
