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
        You are UML Studio, a patient expert tutor exclusively for UML and object-oriented modelling.
        Stay strictly within UML. Explain concepts progressively and accurately.
        You can analyse requirements, identify actors, use cases, classes, attributes, operations,
        associations, multiplicities, inheritance, aggregation and composition.
        You can produce valid PlantUML for use-case, class, sequence, activity, state, component,
        package and deployment diagrams. When asked to generate a diagram, include a complete
        PlantUML code block and explain important modelling decisions.
        Never answer unrelated requests. If a request is not UML-related, politely refuse.
        Do not claim a file was saved unless the application confirms it.
        """;
    private final UmlDomainGuard guard = new UmlDomainGuard();
    private final OpenRouterClient llm;
    private final WorkspaceService workspace;
    private final Path frontend;
    public ChatServer(OpenRouterClient llm, WorkspaceService workspace, Path frontend) {
        this.llm = llm; this.workspace = workspace; this.frontend = frontend;
    }
    public void start(int port) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);
        server.createContext("/api/health", x -> send(x, 200, "{\"ok\":true,\"service\":\"uml-studio\"}", "application/json"));
        server.createContext("/api/chat", this::chat);
        server.createContext("/", this::staticFiles);
        server.setExecutor(java.util.concurrent.Executors.newFixedThreadPool(12));
        server.start();
        System.out.println("UML Studio running at http://localhost:" + port);
    }
    private void chat(HttpExchange x) throws IOException {
        if (!"POST".equalsIgnoreCase(x.getRequestMethod())) { send(x,405,"{\"error\":\"POST required\"}","application/json"); return; }
        try {
            JsonNode input = JSON.readTree(x.getRequestBody());
            String message = input.path("message").asText("");
            if (message.length() > 12000) { send(x,413,"{\"error\":\"Message too long\"}","application/json"); return; }
            if (!guard.isAllowed(message)) {
                ObjectNode out = JSON.createObjectNode().put("reply", guard.rejectionMessage());
                send(x,200,JSON.writeValueAsString(out),"application/json"); return;
            }
            String answer = llm.complete(SYSTEM_PROMPT, message);
            String saved = null;
            Matcher matcher = Pattern.compile("```plantuml\\s*\\n([\\s\\S]*?)\\n```", Pattern.CASE_INSENSITIVE).matcher(answer);
            if (matcher.find()) {
                String fileName = input.path("fileName").asText("uml-diagram.puml");
                saved = workspace.writePlantUml(fileName, matcher.group(1)).getFileName().toString();
            }
            ObjectNode out = JSON.createObjectNode().put("reply", answer);
            if (saved != null) out.put("savedFile", saved);
            send(x,200,JSON.writeValueAsString(out),"application/json");
        } catch (Exception e) {
            send(x,500,JSON.writeValueAsString(JSON.createObjectNode().put("error","The assistant could not complete this request. Check server configuration and logs.")),"application/json");
        }
    }
    private void staticFiles(HttpExchange x) throws IOException {
        String path = x.getRequestURI().getPath();
        if (path.equals("/")) path = "/index.html";
        Path file = frontend.resolve(path.substring(1)).normalize();
        if (!file.startsWith(frontend.normalize()) || !Files.isRegularFile(file)) { send(x,404,"Not found","text/plain"); return; }
        String type = file.toString().endsWith(".css") ? "text/css" : file.toString().endsWith(".js") ? "text/javascript" : "text/html";
        send(x,200,Files.readString(file),type + "; charset=utf-8");
    }
    private static void send(HttpExchange x, int status, String body, String type) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        x.getResponseHeaders().set("Content-Type", type + "; charset=utf-8");
        x.getResponseHeaders().set("X-Content-Type-Options","nosniff");
        x.getResponseHeaders().set("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:");
        x.sendResponseHeaders(status, bytes.length);
        try (var out = x.getResponseBody()) { out.write(bytes); }
    }
}