package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.Locale;
import java.util.regex.Pattern;

/** Conservative routing: explicit research and freshness-sensitive requests use the web tool. */
public final class ResearchIntent {
    private static final Pattern EXPLICIT = Pattern.compile(
        "(?iu)\\b(research|look\\s*up|search\\s+(the\\s+)?(web|internet|online)|find\\s+(recent|latest|current|up\\s+to\\s+date)|investigate|sources\\s+for|fact.?check|verify\\s+(this|that|whether)|compare\\s+(the\\s+)?(latest|current))\\b");
    private static final Pattern FRESH = Pattern.compile(
        "(?iu)\\b(latest|today|right\\s+now|currently|current\\s+(price|version|status|news|law|policy|leader|president|weather|release)|this\\s+week|this\\s+month|202[5-9])\\b");

    public boolean shouldResearch(String message, JsonNode history) {
        String text = message == null ? "" : message.strip();
        if (text.isBlank()) return false;
        if (EXPLICIT.matcher(text).find() || FRESH.matcher(text).find()) return true;
        // Short follow-ups can rely on the immediately preceding research response and its citations.
        if (text.length() <= 100 && isFollowUp(text) && hasResearchInHistory(history)) return false;
        return false;
    }

    private boolean isFollowUp(String text) {
        return text.toLowerCase(Locale.ROOT).matches("(?s).*(\\b(those|these|them|it|that|the sources|the results|compare|summarize|explain|elaborate|more details)\\b).*");
    }

    private boolean hasResearchInHistory(JsonNode history) {
        if (history == null || !history.isArray()) return false;
        for (int i = history.size() - 1; i >= 0; i--) {
            JsonNode item = history.get(i);
            if ("assistant".equals(item.path("role").asText(""))) {
                String content = item.path("content").asText("");
                return content.contains("Sources") || content.contains("https://");
            }
        }
        return false;
    }
}
