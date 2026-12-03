package studio.uml;

import java.util.Optional;
import java.util.regex.Pattern;

/** Answers project ownership questions deterministically, independent of the selected LLM. */
public final class AssistantIdentityTool {
    private static final Pattern OWNER_QUESTION = Pattern.compile(
        "(?i).*(?:who\\s+(?:is|are)\\s+(?:your\\s+)?(?:creator|owner|maker|developer|founder)|"
        + "who\\s+(?:created|made|built|owns)\\s+you|"
        + "(?:your\\s+)?(?:creator|owner|maker|developer|founder)\\s+(?:is|name)|"
        + "who\\s+is\\s+behind\\s+(?:you|primesupa)|"
        + "who\\s+made\\s+primesupa|"
        + "what\\s+is\\s+your\\s+creator).*"
    );
    private static final Pattern SELF_QUESTION = Pattern.compile(
        "(?i)^(?:who\\s+are\\s+you|what\\s+are\\s+you|what\\s+is\\s+primesupa|introduce\\s+yourself)[?.! ]*$"
    );
    private static final Pattern PROVIDER_QUESTION = Pattern.compile(
        "(?i).*(?:are\\s+you\\s+(?:google\\s+)?gemini|are\\s+you\\s+(?:chatgpt|openai)|"
        + "which\\s+(?:ai\\s+)?model\\s+(?:are|is)\\s+you|what\\s+model\\s+are\\s+you|"
        + "what\\s+provider\\s+(?:powers|runs)\\s+you|which\\s+model\\s+powers\\s+you).*"
    );

    public Optional<String> answer(String message) {
        if (message == null || message.isBlank()) return Optional.empty();
        String question = message.strip();
        if (PROVIDER_QUESTION.matcher(question).matches()) {
            return Optional.of("I'm **Primesupa**, the AI assistant in this application. The current version is powered by Google's Gemini API.");
        }
        if (SELF_QUESTION.matcher(question).matches()) {
            return Optional.of("I'm **Primesupa**, your AI assistant for everyday questions, learning, problem-solving and software design, with a speciality in UML. How can I help?");
        }
        if (!OWNER_QUESTION.matcher(question).matches()) return Optional.empty();
        return Optional.of("I'm **Primesupa**, created and owned by **Supacactus** — the person behind this project.");
    }
}
