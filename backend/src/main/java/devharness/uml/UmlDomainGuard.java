package devharness.uml;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Deterministic backend gate for the UML assistant.
 * Keep this check before every LLM request; a system prompt is not a security boundary.
 */
public final class UmlDomainGuard {
    private static final Set<String> UML_TERMS = Set.of(
            "uml", "plantuml", "use case", "use-case", "class diagram", "sequence diagram",
            "activity diagram", "state diagram", "state machine", "component diagram",
            "deployment diagram", "package diagram", "object diagram", "actor",
            "association", "aggregation", "composition", "multiplicity", "generalization",
            "include relationship", "extend relationship", "lifeline", "message flow",
            "class", "interface", "inheritance", "encapsulation", "modelio"
    );
    private static final Pattern DIAGRAM_INTENT = Pattern.compile(
            "\\b(draw|create|generate|build|design|model|analyse|analyze|explain|review|"
            + "validate|convert|describe|diagram|diagramme|uml)\\b",
            Pattern.CASE_INSENSITIVE
    );

    public Decision evaluate(String input) {
        if (input == null || input.isBlank()) {
            return new Decision(false, "Please enter a UML question or describe a system to model.");
        }
        String text = input.toLowerCase(Locale.ROOT);
        boolean hasUmlContext = UML_TERMS.stream().anyMatch(text::contains);
        boolean hasDiagramIntent = DIAGRAM_INTENT.matcher(text).find();

        // Accept direct UML vocabulary, diagram requests, and requirements-to-model requests.
        if (hasUmlContext || (hasDiagramIntent && containsModellingContext(text))) {
            return new Decision(true, "");
        }
        return new Decision(false,
                "I'm UML Studio, an assistant dedicated to UML and software modelling. "
                + "I can explain UML concepts, analyse system requirements, or create UML diagrams. "
                + "Please rephrase your request as a UML modelling question.");
    }

    private boolean containsModellingContext(String text) {
        return text.contains("system") || text.contains("application") || text.contains("software")
                || text.contains("requirements") || text.contains("diagram")
                || text.contains("class") || text.contains("actor");
    }

    public record Decision(boolean allowed, String message) {}
}
