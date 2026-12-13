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

    @Test
    void rejectedIncludeSourceNeverCallsTheRenderer() throws Exception {
        com.sun.net.httpserver.HttpServer kroki =
            com.sun.net.httpserver.HttpServer.create(new java.net.InetSocketAddress("127.0.0.1", 0), 0);
        java.util.concurrent.atomic.AtomicInteger requests = new java.util.concurrent.atomic.AtomicInteger();
        kroki.createContext("/plantuml/png", exchange -> {
            requests.incrementAndGet();
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
        });
        kroki.start();
        try {
            java.net.URI endpoint = java.net.URI.create(
                "http://127.0.0.1:" + kroki.getAddress().getPort() + "/plantuml/");
            UmlDiagramRenderer renderer = new UmlDiagramRenderer(
                java.net.http.HttpClient.newHttpClient(), endpoint);
            String source = """
                @startuml
                  !include_once remote-file.puml
                @enduml
                """;
            assertThrows(IllegalArgumentException.class, () -> renderer.render(source, "png"));
            assertEquals(0, requests.get(), "invalid PlantUML must be rejected before any renderer request");
        } finally {
            kroki.stop(0);
        }
    }
}
