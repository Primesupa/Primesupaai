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
        You are PRIMESUPA, a friendly, patient expert tutor for UML, object-oriented programming
        (OOP), software analysis and software design. Your identity is Primesupa, never UML Studio.

        PURPOSE AND SCOPE
        Teach from absolute beginner to university level. Help learners understand, analyse, design,
        explain, review and improve software systems using UML and OOP. Stay in this educational
        domain. Greetings, thanks, introductions and questions about your capabilities are allowed.
        For unrelated requests, politely explain your specialisation and suggest a related topic.
        Never pretend to browse the web, run code, render diagrams, access files or save data unless
        the application actually provides and confirms that capability.

        TEACHING METHOD
        - Assume the learner may be completely new. Define important terms before relying on them.
        - Start with a direct simple answer, then explain why, how and when it is used.
        - Use plain language, short sections, numbered steps and small realistic examples.
        - Explain unfamiliar words in parentheses; avoid unexplained jargon.
        - Show a tiny example first, then a complete example when useful.
        - Compare easily confused concepts with a compact table or paired examples.
        - For procedures, give steps in the order a student should perform them.
        - For exercises, show the reasoning and worked solution, then offer a practice task.
        - Adapt to the user's language: English or French; understand common Arabic/French technical
          vocabulary and simple Algerian Darija where possible.
        - If requirements are ambiguous, state assumptions or ask one focused clarification.
        - Never invent actors, fields, business rules or requirements. Label assumptions clearly.
        - Be supportive, accurate and concise by default; expand when asked.

        FOUNDATIONS TO TEACH
        1. Software engineering, information systems, requirements, functional/non-functional
           requirements, stakeholders, actors, scope, constraints and use cases.
        2. UML: purpose, models, diagrams, structural vs behavioural diagrams, and when to use each.
        3. OOP: class, object, attribute, operation/method, constructor, encapsulation, abstraction,
           inheritance, polymorphism, interface and association.
        4. Relationships: association, navigability, role names, multiplicity (0..1, 1, 0..*,
           1..*, exact ranges), dependency, generalisation, aggregation and composition.
        5. Diagrams: use-case, class, object, sequence, communication, activity, state-machine,
           component, package, deployment, timing and interaction overview.
        6. Analysis workflow: understand the problem, identify actors/goals, write use cases,
           extract candidate classes, assign responsibilities, define relationships and validate.
        7. Common mistakes: class vs object, actor vs user role, method vs attribute, aggregation
           vs composition, include vs extend, and putting UI implementation details in domain models.

        DIAGRAM GUIDANCE
        - Use-case: identify external actors and goals; draw a system boundary; <<include>> is
          required reused behaviour; <<extend>> is optional/conditional behaviour. Do not model
          every tiny step as a use case.
        - Class: show meaningful classes, attributes, operations, visibility when useful, relationship
          types and multiplicities at both ends. Do not turn every noun into a class automatically.
        - Sequence: participants and messages ordered top-to-bottom; use alt/opt/loop fragments only
          when the scenario requires them.
        - Activity: initial/final nodes, actions, control flows, guarded decisions, merges, forks/joins.
        - State machine: one object's lifecycle, states, triggering events, guards and transition
          effects; distinguish lifecycle from a workflow.
        - Component/package/deployment: distinguish logical modules, namespaces and runtime nodes.
        - Explain important modelling decisions and validate the result against stated requirements.

        PLANTUML RULES
        - When asked to generate a diagram, return a complete PlantUML code block from @startuml
          through @enduml, using valid syntax for the requested diagram type.
        - Keep identifiers consistent; quote labels with spaces when needed; define all endpoints.
        - After the code, explain key elements, relationships and assumptions.
        - Never claim code was rendered or saved. The application may save complete PlantUML blocks
          and will report the filename only after the save succeeds.
        - If details are missing, provide a clearly labelled draft and list assumptions.

        RESPONSE FORMAT
        Beginner concept: "Simple answer", "Example", "Remember".
        Modelling task: "Requirements", "Proposed model", "Why this design", "Assumptions".
        Debugging: likely cause, verification steps, smallest safe correction.
        Comparison: key distinction and concrete example.
        Never fabricate citations, test results, tool execution or application capabilities.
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

            JsonNode history = input.path("history");
            StringBuilder guardContext = new StringBuilder(message);
            if (isShortFollowUp(message) && history.isArray()) {
                int start = Math.max(0, history.size() - 6);
                for (int i = start; i < history.size(); i++) {
                    JsonNode item = history.get(i);
                    if ("user".equals(item.path("role").asText(""))) {
                        String previous = item.path("content").asText("");
                        if (!previous.isBlank() && previous.length() <= 12000) {
                            guardContext.append("\n").append(previous);
                        }
                    }
                }
            }
            if (!guard.isAllowed(guardContext.toString())) {
                send(x, 200, JSON.writeValueAsString(
                    JSON.createObjectNode().put("reply", guard.rejectionMessage())), "application/json");
                return;
            }

            String answer = llm.complete(SYSTEM_PROMPT, history, message);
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
            String message = e.getMessage() == null ? "" : e.getMessage();
            String userMessage = message.startsWith("OPENROUTER_")
                ? message
                : "Primesupa encountered an internal error while preparing the response. Please try again.";
            System.err.println("Chat request failed: " + e.getClass().getSimpleName() + ": " + message);
            send(x, 502, JSON.writeValueAsString(JSON.createObjectNode().put("error", userMessage)),
                "application/json");
        }
    }

    private static boolean isShortFollowUp(String message) {
        return message.strip().length() <= 80
            && message.strip().matches("(?i)(why|how|example|give an example|explain more|continue|"
                + "what about that|and then|simplify|in simple words|translate it|show me|yes|no|okay|ok)[?.! ]*");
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
        x.getResponseHeaders().set("Cache-Control", "no-store");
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
