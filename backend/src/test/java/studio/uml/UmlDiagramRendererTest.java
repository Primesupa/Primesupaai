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
    @Test void boundsRendererResponseReads() throws Exception {
        byte[] accepted = UmlDiagramRenderer.readBounded(new java.io.ByteArrayInputStream(new byte[] {1, 2, 3}), 3);
        assertArrayEquals(new byte[] {1, 2, 3}, accepted);
        assertThrows(IllegalStateException.class, () -> UmlDiagramRenderer.readBounded(
            new java.io.ByteArrayInputStream(new byte[] {1, 2, 3, 4}), 3));
    }

    @Test void rejectsLocalAndRemoteIncludesAndImports() {
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!includeurl https://example.test/a.puml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!include local.puml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!import https://example.test/a.puml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> UmlDiagramRenderer.validateSource("@startuml\n!import /etc/passwd\n@enduml"));
    }
}
