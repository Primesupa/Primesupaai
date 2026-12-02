package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class ChatServer {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String SYSTEM_PROMPT = """
        You are Primesupa, a patient expert tutor exclusively for UML and object-oriented modelling.
        Your product identity is Primesupa. Do not call yourself UML Studio.
        Stay strictly within UML. Explain concepts progressively and accurately.
        Analyse requirements and identify actors, use cases, classes, attributes, operations,
        associations, multiplicities, inheritance, aggregation and composition.
        Produce valid PlantUML for use-case, class, sequence, activity, state, component,
        package and deployment diagrams. Include a complete PlantUML code block when generating.
        Explain important modelling decisions. Never answer unrelated requests.
        Do not claim a file was saved unless the application confirms it.
        """;
    private final UmlDomainGuard guard = new UmlDomainGuard();
    private final OpenRouterClient llm;
    private final GenerateUmlTool generator;
    private final Path frontend;

    public ChatServer(OpenRouterClient llm, WorkspaceService workspace, Path frontend) {
        this.llm = llm;
        this.generator = new GenerateUmlTool(workspace);
        this.frontend = frontend;
    }

    public void start(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);
        server.createContext("/api/health", x ->
            send(x, 200, "{\"ok\":true,\"service\":\"primesupa\"}", "application/json"));
        server.createContext("/api/chat", this::chat);
        server.createContext("/", this::staticFiles);
        server.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(12));
        server.start();
        System.out.println("Primesupa running on port " + port);
    }

    private void chat(HttpExchange x) throws IOException {
        if (!"POST".equalsIgnoreCase(x.getRequestMethod())) {
            send(x, 405, "{\"error\":\"POST required\"}", "application/json");
            return;
        }
        try {
            JsonNode input = JSON.readTree(x.getRequestBody());
            String message = input.path("message").asText("");
            if (message.isBlank()) {
                send(x, 400, "{\"error\":\"A message is required.\"}", "application/json");
                return;
            }
            if (message.length() > 12000) {
                send(x, 413, "{\"error\":\"Message too long\"}", "application/json");
                return;
            }
            StringBuilder guardContext = new StringBuilder(message);
            JsonNode history = input.path("history");
            if (history.isArray()) {
                for (JsonNode item : history) {
                    if ("user".equals(item.path("role").asText(""))) {
                        String previous = item.path("content").asText("");
                        if (!previous.isBlank() && previous.length() <= 12000) {
                            guardContext.append("\\n").append(previous);
                        }
                    }
                }
            }
            if (!guard.isAllowed(guardContext.toString())) {
                send(x, 200, JSON.writeValueAsString(
                    JSON.createObjectNode().put("reply", guard.rejectionMessage())), "application/json");
                return;
            }
            String answer = llm.complete(SYSTEM_PROMPT, input.path("history"), message);
            String saved = null;
            Matcher matcher = Pattern.compile("```plantuml\\s*\\R([\\s\\S]*?)\\R```",
                Pattern.CASE_INSENSITIVE).matcher(answer);
            if (matcher.find()) {
                String fileName = input.path("fileName").asText("uml-diagram.puml");
                saved = generator.execute(fileName, matcher.group(1)).getFileName().toString();
            }
            ObjectNode out = JSON.createObjectNode().put("reply", answer);
            if (saved != null) out.put("savedFile", saved);
            send(x, 200, JSON.writeValueAsString(out), "application/json");
        } catch (Exception e) {
            System.err.println("Chat request failed: " + e.getClass().getSimpleName() + ": " + e.getMessage());
            send(x, 500, JSON.writeValueAsString(JSON.createObjectNode().put("error",
                "The assistant could not complete this request. Please try again or check the server configuration.")),
                "application/json");
        }
    }

    private void staticFiles(HttpExchange x) throws IOException {
        String path = x.getRequestURI().getPath();
        if (path.equals("/")) path = "/index.html";
        Path file = frontend.resolve(path.substring(1)).normalize();
        if (!file.startsWith(frontend.normalize()) || !Files.isRegularFile(file)) {
            send(x, 404, "Not found", "text/plain");
            return;
        }
        String type = file.toString().endsWith(".css") ? "text/css"
            : file.toString().endsWith(".js") ? "text/javascript" : "text/html";
        send(x, 200, Files.readString(file), type);
    }

    private static void send(HttpExchange x, int status, String body, String type) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        x.getResponseHeaders().set("Content-Type", type + "; charset=utf-8");
        x.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        x.getResponseHeaders().set("Referrer-Policy", "strict-origin-when-cross-origin");
        x.getResponseHeaders().set("Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:");
        if ("HEAD".equalsIgnoreCase(x.getRequestMethod())) {
            x.getResponseHeaders().set("Content-Length", Integer.toString(bytes.length));
            x.sendResponseHeaders(status, -1);
            x.close();
            return;
        }
        x.sendResponseHeaders(status, bytes.length);
        try (var out = x.getResponseBody()) {
            out.write(bytes);
        }
    }
}
