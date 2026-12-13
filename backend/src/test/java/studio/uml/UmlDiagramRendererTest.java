package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class UmlDiagramRendererTest {
    @Test
    void rejectedIncludeSourceNeverCallsTheRenderer() throws Exception {
        HttpServer kroki = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        AtomicInteger requests = new AtomicInteger();
        kroki.createContext("/plantuml/png", exchange -> {
            requests.incrementAndGet();
            byte[] body = new byte[0];
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
        });
        kroki.start();
        try {
            URI endpoint = URI.create("http://127.0.0.1:" + kroki.getAddress().getPort() + "/plantuml/");
            UmlDiagramRenderer renderer = new UmlDiagramRenderer(HttpClient.newHttpClient(), endpoint);
            String source = "@startuml\\n  !include_once remote-file.puml\\n@enduml";
            assertThrows(IllegalArgumentException.class, () -> renderer.render(source, "png"));
            assertEquals(0, requests.get(), "invalid PlantUML must be rejected before any renderer request");
        } finally {
            kroki.stop(0);
        }
    }
}
