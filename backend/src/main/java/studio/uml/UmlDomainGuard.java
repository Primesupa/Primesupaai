package studio.uml;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/** Backend domain boundary. The model is never called for requests rejected here. */
public final class UmlDomainGuard {
    private static final List<String> TERMS = List.of(
        "uml", "plantuml", "diagram", "use case", "use-case", "cas d'utilisation",
        "class diagram", "diagramme de classes", "sequence diagram", "diagramme de sequence",
        "activity diagram", "diagramme d'activites", "state diagram", "diagramme d'etats",
        "state machine", "machine a etats", "component diagram", "deployment diagram",
        "package diagram", "acteur", "actor", "multiplicity", "multiplicite",
        "association", "aggregation", "aggregation", "composition", "inheritance",
        "heritage", "generalisation", "generalization", "dependency", "dependance",
        "interface", "class", "classe", "object", "objet", "lifeline", "message",
        "sequence", "activity", "activite", "plant uml", "entity relationship",
        "modele", "modelisation", "modelling", "modeling"
    );

    public boolean isAllowed(String userMessage) {
        if (userMessage == null || userMessage.isBlank()) return false;
        String normalized = Normalizer.normalize(userMessage, Normalizer.Form.NFD)
            .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
        return TERMS.stream().anyMatch(term -> normalized.contains(term));
    }

    public String rejectionMessage() {
        return "I'm UML Studio, an assistant specialised exclusively in UML and object-oriented modelling. " +
               "I can help with UML concepts, diagrams, PlantUML, and modelling analysis. " +
               "Please rephrase your request as a UML-related task.";
    }
}