package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UmlSourceValidatorTest {
    private final UmlSourceValidator validator = new UmlSourceValidator();

    @Test void acceptsAWellFormedUseCaseDiagram() {
        String source = """
            @startuml
            actor User
            rectangle "Address Book" {
              usecase "Open book" as Open
              usecase "Save changes" as Save
            }
            Save ..> Open : <<extend>>
            @enduml
            """;
        assertTrue(validator.validate(source).valid());
    }

    @Test void rejectsMissingOrRepeatedDiagramMarkers() {
        assertFalse(validator.validate("actor User").valid());
        assertFalse(validator.validate("@startuml\n@enduml\n@startuml\n@enduml").valid());
    }

    @Test void rejectsDuplicateAliases() {
        var result = validator.validate("@startuml\nclass Person as P\nclass Place as P\n@enduml");
        assertFalse(result.valid());
        assertTrue(result.errors().stream().anyMatch(e -> e.contains("Duplicate")));
    }

    @Test void rejectsIncludeAndExtendRelationsWithNonUseCaseEndpoints() {
        var result = validator.validate("@startuml\nclass A\nusecase \"Open\" as Open\nA ..> Open : <<include>>\n@enduml");
        assertFalse(result.valid());
        assertTrue(result.errors().stream().anyMatch(e -> e.contains("two declared use cases")));
    }

    @Test void rejectsIncludeAndExtendLabelsWithoutARecognisedDashedRelationship() {
        var result = validator.validate("@startuml\\nusecase Open\\nusecase Save\\nOpen : <<include>>\\n@enduml");
        assertFalse(result.valid());
        assertTrue(result.errors().stream().anyMatch(e -> e.contains("dashed PlantUML relationship")));
    }

    @Test void reportsStaticValidationLimitEvenWhenChecksPass() {
        var result = validator.validate("@startuml\\nAlice -> Bob\\n@enduml");
        assertTrue(result.valid());
        assertTrue(result.warnings().stream().anyMatch(w -> w.contains("does not prove")));
    }

    @Test void rejectsImportsAndBoundsSourceSize() {
        assertFalse(validator.validate("@startuml\n!include local.puml\n@enduml").valid());
        assertFalse(validator.validate("@startuml\n" + "x".repeat(50_001) + "\n@enduml").valid());
    }
}
