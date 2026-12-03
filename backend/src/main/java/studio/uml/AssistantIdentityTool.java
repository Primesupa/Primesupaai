package studio.uml;

import java.util.Optional;
import java.util.regex.Pattern;

/** Answers project ownership questions deterministically, independent of the selected LLM. */
public final class AssistantIdentityTool {
    private static final Pattern IDENTITY = Pattern.compile(
        "(?i).*(?:who\\s+(?:is|are)\\s+(?:your\\s+)?(?:creator|owner|maker|developer|founder)|"
        + "who\\s+(?:created|made|built|owns)\\s+you|"
        + "(?:your\\s+)?(?:creator|owner|maker|developer|founder)\\s+(?:is|name)|"
        + "who\\s+is\\s+behind\\s+(?:you|primesupa)|"
        + "who\\s+made\\s+primesupa|"
        + "what\\s+is\\s+your\\s+creator).*"
    );

    public Optional<String> answer(String message) {
        if (message == null || message.isBlank()) return Optional.empty();
        if (!IDENTITY.matcher(message.strip()).matches()) return Optional.empty();
        return Optional.of("My creator and owner is **Supacactus** — the person behind the Primesupa project. I'm Primesupa, an AI assistant powered by a model selected through OpenRouter.");
    }
}
