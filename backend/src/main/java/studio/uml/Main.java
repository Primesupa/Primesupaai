package studio.uml;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

public final class Main {
    public static void main(String[] args) throws Exception {
        Map<String,String> env = new HashMap<>();
        Path dotenv = Path.of(".env");
        if (Files.isRegularFile(dotenv)) {
            for (String line : Files.readAllLines(dotenv)) {
                String value=line.strip(); int eq=value.indexOf('=');
                if (!value.isEmpty() && !value.startsWith("#") && eq>0)
                    env.put(value.substring(0,eq).strip(),value.substring(eq+1).strip().replaceAll("^[\\\"']|[\\\"']$",""));
            }
        }
        env.putAll(System.getenv());
        String key=env.getOrDefault("OPENROUTER_API_KEY","");
        if(key.isBlank()) throw new IllegalStateException("Set OPENROUTER_API_KEY in .env or environment.");
        int port=Integer.parseInt(env.getOrDefault("PORT","8080"));
        Path root=Path.of(env.getOrDefault("WORKSPACE_DIR","workspace")).toAbsolutePath().normalize();
        Path frontend=Path.of("frontend").toAbsolutePath().normalize();
        new ChatServer(new OpenRouterClient(key,env.getOrDefault("OPENROUTER_MODEL","openrouter/free")),
            new WorkspaceService(root),frontend,env.getOrDefault("TAVILY_API_KEY","")).start(port);
    }
}