package studio.uml;

import java.nio.file.Path;
import java.util.Map;

public final class Main {
    public static void main(String[] args) throws Exception {
        Map<String,String> env = System.getenv();
        String key = env.getOrDefault("OPENROUTER_API_KEY", "");
        if (key.isBlank()) throw new IllegalStateException("Set OPENROUTER_API_KEY in your environment or .env file.");
        int port = Integer.parseInt(env.getOrDefault("PORT","8080"));
        Path root = Path.of(env.getOrDefault("WORKSPACE_DIR","workspace")).toAbsolutePath().normalize();
        WorkspaceService workspace = new WorkspaceService(root);
        Path frontend = Path.of("frontend").toAbsolutePath().normalize();
        new ChatServer(new OpenRouterClient(key,env.getOrDefault("OPENROUTER_MODEL","openrouter/auto")),
            workspace,frontend).start(port);
    }
}