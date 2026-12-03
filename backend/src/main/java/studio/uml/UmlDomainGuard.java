package studio.uml;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Backend domain boundary. This check runs before the LLM provider is called.
 * Strong UML markers are accepted directly; ambiguous concepts need UML context.
 */
public final class UmlDomainGuard {
    private static final List<String> STRONG_MARKERS = List.of(
        "uml", "plantuml", "plant uml", "use case", "use-case", "cas d'utilisation",
        "class diagram", "diagramme de classes", "sequence diagram", "diagramme de sequence",
        "activity diagram", "diagramme d'activites", "state diagram", "state machine",
        "machine a etats", "component diagram", "deployment diagram", "package diagram",
        "object diagram", "communication diagram", "system sequence", "diagramme de cas d'utilisation",
        "diagramme de composants", "diagramme de deploiement", "diagramme d'objets"
    );
    private static final List<String> CONCEPT_MARKERS = List.of(
        "multiplicity", "multiplicite", "association", "aggregation", "composition",
        "inheritance", "heritage", "generalisation", "generalization", "dependency",
        "dependance", "interface", "lifeline", "encapsulation", "polymorphism",
        "polymorphisme", "abstraction", "actor", "acteur", "include relationship",
        "extend relationship"
    );
    private static final Pattern SIMPLE_GREETING = Pattern.compile(
        "^(hi|hello|hey|hiya|howdy|good morning|good afternoon|good evening|how are you|what\\s+is up)( there)?[.!?, ]*$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern BASIC_HELP = Pattern.compile(
        "^(primesupa|thanks|thank you|thank you primesupa|who are you|what is your name|"
        + "what can you do|help|help me|what is uml|what is oop|what is a class|what is class|"
        + "what is an object|what is object|what is an attribute|what is a method|"
        + "what is inheritance|what is encapsulation|what is polymorphism|what is abstraction|"
        + "what is an actor|what is a use case|what is association|what is multiplicity|"
        + "what is aggregation|what is composition|what is dependency|"
        + "explique uml|c'est quoi uml|qu'est-ce que uml|c'est quoi une classe|"
        + "c'est quoi un objet|definition de uml|definir uml)[?.! ]*$",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern GENERIC_MODEL_REQUEST = Pattern.compile(
        "\\b(create|draw|generate|design|model|analyse|analyze|explain|review|"
        + "validate|convert|describe|identify|concevoir|generer|expliquer|analyser)\\b",
        Pattern.CASE_INSENSITIVE
    );

    public boolean isAllowed(String userMessage) {
        if (userMessage == null || userMessage.isBlank()) return false;
        String normalized = Normalizer.normalize(userMessage, Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).strip();

        // Let simple conversation openers reach the model; unrelated requests remain blocked.
        if (SIMPLE_GREETING.matcher(normalized).matches() || BASIC_HELP.matcher(normalized).matches()) return true;

        if (STRONG_MARKERS.stream().anyMatch(normalized::contains)) return true;

        long conceptCount = CONCEPT_MARKERS.stream().filter(normalized::contains).distinct().count();
        if (conceptCount >= 2) return true;

        boolean objectOrientedContext = normalized.contains("object-oriented")
            || normalized.contains("object oriented") || normalized.contains("oop")
            || normalized.contains("oriented object");
        if (objectOrientedContext && conceptCount >= 1) return true;

        return GENERIC_MODEL_REQUEST.matcher(normalized).find()
            && (normalized.contains("software system") || normalized.contains("application requirements")
                || normalized.contains("system requirements") || normalized.contains("use cases")
                || normalized.contains("classes and relationships"));
    }

    public String rejectionMessage() {
        return "I'm Primesupa, an assistant specialised exclusively in UML and object-oriented modelling. "
            + "I can explain UML concepts, analyse system requirements, create UML diagrams, and work with PlantUML. "
            + "Please rephrase your request as a UML-related task.";
    }
}
