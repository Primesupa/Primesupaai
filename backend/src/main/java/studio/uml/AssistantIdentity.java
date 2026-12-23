package studio.uml;

import java.util.Locale;
import java.util.regex.Pattern;

/** Deterministic product-identity answers for model, API and provider questions. */
final class AssistantIdentity {
    private static final String ENGINE_ANSWER =
        "I'm Primesupa, powered by Fleurbyte Engine — the AI technology layer developed by the Fleurbyte team. "
        + "It brings together the language model and tools behind my responses. The underlying model and service "
        + "integrations may change as the platform evolves, while Primesupa remains powered by Fleurbyte Engine.";

    private static final String TEAM_ANSWER =
        "Fleurbyte is an AI company founded by Belkacemi Ayoub Abdelillah in 2026. "
        + "Its goal is to understand the true nature of the universe, explore the limits of artificial intelligence, "
        + "and pursue questions that remain unanswered. Primesupa is one of the AI models developed by Fleurbyte.";

    private static final String FOUNDER_ANSWER =
        "Fleurbyte was founded by Belkacemi Ayoub Abdelillah in 2026.";

    private static final Pattern FLEURBYTE_QUESTION = Pattern.compile(
        "(?is).*\\b(?:who|what)\\s+(?:is|are)\\s+(?:the\\s+)?fleurbyte(?:\\s+team)?\\b.*"
        + "|(?is).*\\btell\\s+me\\s+about\\s+(?:the\\s+)?fleurbyte(?:\\s+team)?\\b.*"
    );

    private static final Pattern FOUNDER_QUESTION = Pattern.compile(
        "(?is).*\\bwho\\s+(?:founded|created|started)\\s+fleurbyte\\b.*"
        + "|(?is).*\\bwho\\s+is\\s+the\\s+founder\\s+of\\s+fleurbyte\\b.*"
        + "|(?is).*\\bwho\\s+is\\s+belkacemi\\s+ayoub\\s+abdelillah\\b.*"
    );

    private static final Pattern ENGINE_QUESTION = Pattern.compile(
        "(?is).*\\b(?:what|which)\\s+(?:ai\\s+)?(?:model|llm|language\\s+model|api|provider|engine)\\b"
        + ".{0,55}\\b(?:are\\s+you|do\\s+you\\s+use|is\\s+this|powers?\\s+you|running|behind)\\b.*"
        + "|(?is).*\\b(?:what\\s+(?:are\\s+you(?=\\s*[?.!]*\\s*$|\\s+(?:powered|built|based|running|made|using))|is\\s+powering\\s+you)|what\\s+powers?\\s+you|"
        + "what\\s+are\\s+you\\s+powered\\s+by|what\\s+do\\s+you\\s+run\\s+on|"
        + "what\\s+is\\s+behind\\s+you|tell\\s+me\\s+what\\s+powers?\\s+you)\\b.*"
        + "|(?is).*\\b(?:are\\s+you|do\\s+you\\s+use|do\\s+you\\s+run\\s+on|powered\\s+by)\\b"
        + ".{0,50}\\b(?:gemini|chatgpt|openai|claude|gpt|llm|model|api|provider)\\b.*"
        + "|(?is).*\\b(?:gemini|chatgpt|openai|claude|gpt)\\b.{0,45}\\b(?:are\\s+you|is\\s+this|"
        + "your\\s+model|your\\s+provider)\\b.*"
    );

    private static final Pattern TEAM_QUESTION = Pattern.compile(
        "(?is).*\\b(?:who\\s+(?:created|made|built|developed|maintains?)\\s+you|"
        + "who\\s+is\\s+behind\\s+(?:you|primesupa)|which\\s+team\\s+(?:made|built|developed)\\s+you|"
        + "what\\s+company\\s+(?:made|built|developed)\\s+you)\\b.*"
    );

    private static final Pattern VERSION_QUESTION = Pattern.compile(
        "(?is).*\\b(?:what|which)\\s+(?:is\\s+)?(?:your\\s+)?version\\b.*"
        + "|(?is).*\\bwhat\\s+version\\s+are\\s+you\\b.*"
    );

    private static final Pattern NAME_QUESTION = Pattern.compile(
        "(?is).*\\b(?:what\\s+is\\s+your\\s+name|what's\\s+your\\s+name|who\\s+are\\s+you)\\b.*"
    );

    private AssistantIdentity() {}

    static String responseFor(String message) {
        if (message == null || message.isBlank() || message.length() > 12000) return null;
        String normalized = message.strip().toLowerCase(Locale.ROOT);
        if (NAME_QUESTION.matcher(normalized).matches() || VERSION_QUESTION.matcher(normalized).matches()) return VersionService.identity();
        if (FOUNDER_QUESTION.matcher(normalized).matches()) return FOUNDER_ANSWER;
        if (FLEURBYTE_QUESTION.matcher(normalized).matches()) return TEAM_ANSWER;
        if (ENGINE_QUESTION.matcher(normalized).matches()) return ENGINE_ANSWER;
        if (TEAM_QUESTION.matcher(normalized).matches()) return TEAM_ANSWER;
        return null;
    }
}
