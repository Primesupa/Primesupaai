package studio.uml;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Backend domain boundary. This check runs before the LLM provider is called. */
public final class UmlDomainGuard {
    private static final List<String> TERMS = List.of(
        "uml", "plantuml", "plant uml", "diagram", "diagramme",
        "use case", "use-case", "cas d'utilisation", "class diagram", "diagramme de classes",
        "sequence diagram", "diagramme de sequence", "activity diagram", "diagramme d'activites",
        "state diagram", "state machine", "machine a etats", "component diagram",
        "deployment diagram", "package diagram", "object diagram", "communication diagram",
        "actor", "acteur", "multiplicity", "multiplicite", "association", "aggregation",
        "composition", "inheritance", "heritage", "generalisation", "generalization",
        "dependency", "dependance", "interface", "lifeline", "encapsulation",
        "polymorphism", "polymorphisme", "abstraction", "abstrait",
        "modelio", "requirement analysis", "analyse des besoins", "system sequence"
    );

    private static final Pattern GENERIC_MODEL_REQUEST = Pattern.compile(
        "\\b(create|draw|generate|design|model|analyse|analyze|explain|review|"
        + "validate|convert|describe|identify|concevoir|generer|expliquer|analyser)\\b",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern CLASS_TERM = Pattern.compile(
        "\\b(class|classes|classe|classes)\\b", Pattern.CASE_INSENSITIVE
    );

    public boolean isAllowed(String userMessage) {
        if (userMessage == null || userMessage.isBlank()) return false;
        String normalized = Normalizer.normalize(userMessage, Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
        boolean hasUmlSignal = TERMS.stream().anyMatch(normalized::contains);
        if (hasUmlSignal) return true;
        return GENERIC_MODEL_REQUEST.matcher(normalized).find()
            && (normalized.contains("software system") || normalized.contains("application requirements")
                || normalized.contains("system requirements") || normalized.contains("use cases")
                || normalized.contains("classes and relationships") || CLASS_TERM.matcher(normalized).find()
                   && normalized.contains("relationship"));
    }

    public String rejectionMessage() {
        return "I'm UML Studio, an assistant specialised exclusively in UML and object-oriented modelling. "
            + "I can explain UML concepts, analyse system requirements, create UML diagrams, and work with PlantUML. "
            + "Please rephrase your request as a UML-related task.";
    }
}
