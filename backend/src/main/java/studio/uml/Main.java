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
                String value = line.strip();
                int eq = value.indexOf('=');
                if (!value.isEmpty() && !value.startsWith("#") && eq > 0) {
                    env.put(value.substring(0, eq).strip(),
                        value.substring(eq + 1).strip().replaceAll("^[\\\"']|[\\\"']$", ""));
                }
            }
        }
        env.putAll(System.getenv());
        String key = env.getOrDefault("GEMINI_API_KEY", "");
        int port = Integer.parseInt(env.getOrDefault("PORT", "8080"));
        Path root = Path.of(env.getOrDefault("WORKSPACE_DIR", "workspace")).toAbsolutePath().normalize();
        Path frontend = Path.of("frontend").toAbsolutePath().normalize();
        String model = env.getOrDefault("GEMINI_MODEL", "gemini-3.5-flash-lite");
        MongoDatabaseService database = new MongoDatabaseService(
            env.getOrDefault("MONGODB_URI", ""), env.getOrDefault("MONGODB_DATABASE", "primesupa"));
        Runtime.getRuntime().addShutdownHook(new Thread(database::close));
        if (database.isConfigured()) {
            Thread schemaInitializer = new Thread(() -> {
                while (!database.isSchemaReady()) {
                    try {
                        database.initializeSchema();
                        System.out.println("MongoDB schema indexes are ready.");
                    } catch (Exception error) {
                        System.err.println("MongoDB schema setup delayed; retrying (" 
                            + error.getClass().getSimpleName() + ").");
                        try { Thread.sleep(10_000L); }
                        catch (InterruptedException interrupted) {
                            Thread.currentThread().interrupt();
                            return;
                        }
                    }
                }
            }, "mongodb-schema-initializer");
            schemaInitializer.setDaemon(true);
            schemaInitializer.start();
        }
        EmailService email = new EmailService(env);
        String otpSecret = env.getOrDefault("APP_SECRET", "").isBlank()
            ? (env.getOrDefault("SMTP_PASSWORD", "").isBlank()
                ? env.getOrDefault("GMAIL_RELAY_SECRET", "") : env.get("SMTP_PASSWORD"))
            : env.get("APP_SECRET");
        boolean production = "true".equalsIgnoreCase(env.getOrDefault("RENDER", ""))
            || !env.getOrDefault("RENDER_SERVICE_ID", "").isBlank()
            || "production".equalsIgnoreCase(env.getOrDefault("APP_ENV", ""));
        String turnstileSiteKey = env.getOrDefault("TURNSTILE_SITE_KEY", "");
        String turnstileSecretKey = env.getOrDefault("TURNSTILE_SECRET_KEY", "");
        if (!production) {
            if (turnstileSiteKey.isBlank()) turnstileSiteKey = "1x00000000000000000000AA";
            if (turnstileSecretKey.isBlank()) turnstileSecretKey = "1x0000000000000000000000000000000AA";
        }
        if (production && turnstileSiteKey.isBlank()) {
            System.err.println("ERROR: TURNSTILE_SITE_KEY is missing. Email sign-in and sign-up will remain unavailable.");
        }
        if (production && turnstileSecretKey.isBlank()) {
            System.err.println("ERROR: TURNSTILE_SECRET_KEY is missing. Email sign-in and sign-up will remain unavailable.");
        }
        AuthService auth = new AuthService(database, env.getOrDefault("GOOGLE_CLIENT_ID", ""), email,
            otpSecret, turnstileSiteKey, turnstileSecretKey, env.getOrDefault("GOOGLE_CLIENT_SECRET", ""));
        System.out.println("Cloudflare Turnstile configured: " + auth.captchaEnabled() + ".");
        System.out.println("Google OAuth popup configured: " + auth.googleConfigured() + ".");
        GeminiClient gemini = new GeminiClient(key, model);
        System.out.println("Gemini configured: " + gemini.isConfigured() + " (model: " + gemini.modelName() + ").");
        if (gemini.isConfigured()) {
            try {
                String availability = gemini.verifyModelAvailability();
                System.out.println("Gemini model availability check: " + availability
                    + " (active model: " + gemini.modelName() + ").");
            } catch (Exception error) {
                System.err.println("Gemini model availability check failed ("
                    + error.getClass().getSimpleName() + ", "
                    + (error.getMessage() == null ? "no diagnostic" : error.getMessage()) + ").");
            }
        }
        System.out.println("Email provider configured: " + email.isConfigured() + " (" + email.providerName() + ").");
        System.out.println("Email verification enabled: " + auth.emailVerificationConfigured() + ".");
        new ChatServer(gemini, new WorkspaceService(root), frontend,
            env.getOrDefault("TAVILY_API_KEY", ""), database, auth).start(port);
        if (gemini.isConfigured()) {
            Thread geminiSmokeCheck = new Thread(() -> {
                try {
                    gemini.verifyGenerateContent();
                } catch (Exception error) {
                    String diagnostic = error.getMessage() == null ? "no diagnostic" : error.getMessage();
                    System.err.println("Gemini generateContent smoke test failed ("
                        + error.getClass().getSimpleName() + ", " + diagnostic + ").");
                }
                try {
                    gemini.verifyFunctionCalling();
                } catch (Exception error) {
                    String diagnostic = error.getMessage() == null ? "no diagnostic" : error.getMessage();
                    System.err.println("Gemini function-calling smoke test failed ("
                        + error.getClass().getSimpleName() + ", " + diagnostic + ").");
                }
            }, "gemini-generate-content-smoke-check");
            geminiSmokeCheck.setDaemon(true);
            geminiSmokeCheck.start();
        }
        Thread emailCheck = new Thread(() ->
            System.out.println("Email provider readiness check: " + email.verifyConnectionStatus() + "."),
            "email-provider-readiness-check");
        emailCheck.setDaemon(true);
        emailCheck.start();
    }
}
