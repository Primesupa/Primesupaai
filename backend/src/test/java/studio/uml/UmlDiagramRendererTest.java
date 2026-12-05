package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UmlDiagramRendererTest {
    @Test void acceptsACompletePlantUmlDiagram() {
        assertEquals("@startuml\nAlice -> Bob\n@enduml",
            UmlDiagramRenderer.validateSource("@startuml\nAlice -> Bob\n@enduml"));
    }
    @Test void rejectsMissingMarkersAndOversizedSources() {
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("Alice -> Bob"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n" + "x".repeat(100_001) + "\n@enduml"));
    }
    @Test void rejectsLocalAndRemoteIncludesAndImports() {
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!includeurl https://example.test/a.puml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!include local.puml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!import https://example.test/a.puml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!import /etc/passwd\n@enduml"));
    }
}
