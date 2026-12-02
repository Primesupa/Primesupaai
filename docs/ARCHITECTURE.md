# Architecture

UML Studio uses a small Java 17 backend and a static browser client.

1. The browser sends a message to `POST /api/chat`.
2. `UmlDomainGuard` validates the request before any LLM request is made.
3. `OpenRouterClient` sends an allowed request with the UML-only system prompt.
4. If the answer contains a PlantUML fenced block, `WorkspaceService` stores it as a `.puml` artifact.
5. The backend returns the answer and, when applicable, the saved filename.

The initial implementation uses Java's built-in `HttpServer`, `HttpClient`, and Jackson. This keeps the runtime small and avoids a framework requirement.