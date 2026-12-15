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
        String source = """
            @startuml
            usecase Open
            usecase Save
            Open : <<include>>
            @enduml
            """;
        var result = validator.validate(source);
        assertFalse(result.valid());
        assertTrue(result.errors().stream().anyMatch(e -> e.contains("dashed PlantUML relationship")));
    }
    @Test void rejectsEveryPlantUmlIncludeAndImportDirectiveVariant() {
        for (String directive : java.util.List.of(
                "!include", "!include_once", "!include_many", "!includeurl",
                "!includeurl_once", "!includesub", "!includedef", "!import")) {
            String source = """
                @startuml
                  %s remote-file.puml
                @enduml
                """.formatted(directive);
            var result = validator.validate(source);
            assertFalse(result.valid(), "directive must be rejected: " + directive);
            assertTrue(result.errors().stream().anyMatch(error -> error.contains("include and import")),
                "expected include/import rejection for " + directive);
        }
    }

    @Test void includeDirectiveMatchingIsCaseInsensitiveAndAllowsWhitespaceAfterBang() {
        var result = validator.validate("""
            @startuml
              !   INCLUDEURL_ONCE remote-file.puml
            @enduml
            """);
        assertFalse(result.valid());
        assertTrue(result.errors().stream().anyMatch(error -> error.contains("include and import")));
    }

    @Test void reportsStaticValidationLimitEvenWhenChecksPass() {
        String source = """
            @startuml
            Alice -> Bob
            @enduml
            """;
        var result = validator.validate(source);
        assertTrue(result.valid());
        assertTrue(result.warnings().stream().anyMatch(w -> w.contains("does not prove")));
    }
    @Test void rejectsImportsAndBoundsSourceSize() {
        assertFalse(validator.validate("@startuml\n!include local.puml\n@enduml").valid());
        assertFalse(validator.validate("@startuml\n" + "x".repeat(50_001) + "\n@enduml").valid());
    }
}
