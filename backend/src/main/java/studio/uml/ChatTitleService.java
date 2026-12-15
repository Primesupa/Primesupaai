package studio.uml;

import java.util.ArrayDeque;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executor;
import java.util.regex.Pattern;

/** Asynchronous, bounded conversation-title generation; never part of the chat response path. */
public final class ChatTitleService {
    public interface Store {
        boolean canGenerateTitle(String ownerId, String chatId, int maximumAttempts);
        boolean claimTitleGeneration(String ownerId, String chatId, int maximumAttempts);
        void completeTitleGeneration(String ownerId, String chatId, String title, String source, boolean exhausted);
        void failTitleGeneration(String ownerId, String chatId);
        void skipTitleGeneration(String ownerId, String chatId);
    }
    @FunctionalInterface public interface Generator { String generate(TitlePrompt prompt) throws Exception; }
    public record TitlePrompt(String systemInstruction, String userContent) {}
    private static final int REQUEST_LIMIT = 30;
    private static final long WINDOW_MILLIS = 60L * 60L * 1000L;
    private static final ConcurrentHashMap<String, ArrayDeque<Long>> REQUESTS = new ConcurrentHashMap<>();
    private static final Pattern SECRET = Pattern.compile(
        "(?is)(-----BEGIN [A-Z ]*PRIVATE KEY-----|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{20,}\\.[A-Za-z0-9_-]{10,}|\\bBearer\\s+[A-Za-z0-9._~+/-]{16,}|\\b(?:api[_ -]?key|access[_ -]?token|refresh[_ -]?token|secret|password)\\s*[:=]\\s*[^\\s]{12,})");
    private static final Pattern GENERIC = Pattern.compile(
        "(?iu)^(?:new chat|new conversation|conversation|chat|hello|hi|hey|untitled|untitled chat)[.!? ]*$");
    private final Store store;
    private final Generator generator;
    private final Executor executor;

    public ChatTitleService(Store store, Generator generator, Executor executor) {
        this.store = java.util.Objects.requireNonNull(store);
        this.generator = java.util.Objects.requireNonNull(generator);
        this.executor = java.util.Objects.requireNonNull(executor);
    }

    public void schedule(String ownerId, String chatId, String firstUserMessage,
                         String firstAssistantReply, String fallbackTitle, boolean fileAnalysis) {
        if (ownerId == null || ownerId.isBlank() || chatId == null || chatId.isBlank()) return;
        String user = safeSnippet(firstUserMessage), reply = safeSnippet(firstAssistantReply);
        if (user.isBlank() || reply.isBlank()) return;
        if (containsSecret(user) || containsSecret(reply) || fileAnalysis || looksLikeFileAnalysis(user)) {
            store.skipTitleGeneration(ownerId, chatId);
            return;
        }
        if (!store.canGenerateTitle(ownerId, chatId, 2)) return;
        if (!allowRequest(ownerId, System.currentTimeMillis())) return;
        if (!store.claimTitleGeneration(ownerId, chatId, 2)) return;
        try {
            executor.execute(() -> {
                long started = System.nanoTime();
                try {
                    String raw = generator.generate(buildPrompt(user, reply));
                    String cleaned = cleanGeneratedTitle(raw);
                    boolean accepted = !cleaned.isBlank() && !GENERIC.matcher(cleaned).matches();
                    String title = accepted ? limitAtWord(cleaned, 60) : summarizeFallback(user);
                    store.completeTitleGeneration(ownerId, chatId, title,
                        accepted ? "ai" : "auto-first-message", !accepted);
                    System.out.println("Conversation title generation status=200 latency_ms=" + elapsedMillis(started) + ".");
                } catch (Exception failure) {
                    store.failTitleGeneration(ownerId, chatId);
                    String status = failure.getMessage() != null && failure.getMessage().matches("(?s).*\\b429\\b.*")
                        ? "429" : "error";
                    System.out.println("Conversation title generation status=" + status
                        + " latency_ms=" + elapsedMillis(started) + ".");
                }
            });
        } catch (RuntimeException rejected) {
            store.failTitleGeneration(ownerId, chatId);
            System.out.println("Conversation title generation status=deferred latency_ms=0.");
        }
    }

    public static TitlePrompt buildPrompt(String firstUserMessage, String firstAssistantReply) {
        String system = "Write a title for this conversation in at most 6 words, in the same language as the user's message (English, French, Arabic, Darija and so on). No quotes, no trailing punctuation, no emoji, no markdown, no 'Title:' prefix. Name the topic, not the greeting. Return only the title.";
        return new TitlePrompt(system, "First user message:\n" + safeSnippet(firstUserMessage)
            + "\n\nFirst assistant reply:\n" + safeSnippet(firstAssistantReply));
    }

    public static String sanitizeTitle(String raw, String fallback) {
        String clean = cleanGeneratedTitle(raw);
        if (clean.isBlank() || GENERIC.matcher(clean).matches()) return sanitizeFallback(fallback);
        return limitAtWord(clean, 60);
    }

    public static String cleanGeneratedTitle(String raw) {
        if (raw == null) return "";
        String clean = raw.replaceAll("(?is)<[^>]*>", " ")
            .replaceAll("[\\r\\n\\t]+", " ")
            .replaceAll("[*_#`~>]", " ").replace("[", " ").replace("]", " ").replace("(", " ").replace(")", " ")
            .replaceAll("\\s+", " ").trim();
        for (int i = 0; i < 2 && clean.length() >= 2; i++) {
            char first = clean.charAt(0), last = clean.charAt(clean.length() - 1);
            if ((first == '"' && last == '"') || (first == '\'' && last == '\'')
                || (first == '“' && last == '”') || (first == '‘' && last == '’')) {
                clean = clean.substring(1, clean.length() - 1).trim();
            } else break;
        }
        clean = clean.replaceAll("(?i)^\\s*title\\s*:\\s*", "")
            .replaceAll("[\\p{Punct}\\s]+$", "").replaceAll("\\s+", " ").trim();
        return clean;
    }

    public static String cleanUserTitle(String value) {
        if (value == null) return "";
        String clean = value.replaceAll("(?is)<[^>]*>", " ")
            .replaceAll("[\\r\\n\\t]+", " ").replaceAll("\\s+", " ").trim();
        if (clean.length() > 60) clean = limitAtWord(clean, 60);
        return clean;
    }

    public static String summarizeFallback(String firstMessage) {
        if (containsSecret(firstMessage)) return "New chat";
        String clean = sanitizeFallback(firstMessage);
        if (clean.isBlank() || GENERIC.matcher(clean).matches()) return "New chat";
        String[] words = clean.split("\\s+");
        if (words.length > 7) clean = String.join(" ", java.util.Arrays.copyOf(words, 7));
        return limitAtWord(clean, 60);
    }

    public static String sanitizeFallback(String value) {
        if (value == null) return "";
        String clean = value.replaceAll("(?is)<[^>]*>", " ")
            .replaceAll("(?is)```[\\s\\S]*?```", " ")
            .replaceAll("https?://\\S+", " ")
            .replaceAll("[\\r\\n\\t]+", " ").replaceAll("\\s+", " ").trim();
        clean = clean.replaceAll("(?iu)^(?:hi|hello|hey|hiya|yo|good morning|good afternoon|good evening)[,!.? ]+", "");
        return limitAtWord(clean, 60);
    }

    public static boolean containsSecret(String text) { return text != null && SECRET.matcher(text).find(); }

    public static boolean looksLikeFileAnalysis(String text) {
        if (text == null) return false;
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("<file content>") || lower.contains("attached pdf document:")
            || lower.contains("please analyze the attached files")) return true;
        if (text.length() < 500) return false;
        long structural = text.chars().filter(ch -> "{}[]<>;=|".indexOf(ch) >= 0).count();
        return structural > text.length() / 12;
    }

    public static boolean allowRequest(String ownerId, long nowMillis) {
        if (ownerId == null || ownerId.isBlank()) return false;
        ArrayDeque<Long> window = REQUESTS.computeIfAbsent(ownerId, ignored -> new ArrayDeque<>());
        synchronized (window) {
            while (!window.isEmpty() && nowMillis - window.peekFirst() >= WINDOW_MILLIS) window.removeFirst();
            if (window.size() >= REQUEST_LIMIT) return false;
            window.addLast(nowMillis);
            return true;
        }
    }
    static void clearRateLimitsForTests() { REQUESTS.clear(); }
    private static String safeSnippet(String text) { return text == null ? "" : text.substring(0, Math.min(500, text.length())); }
    private static String limitAtWord(String value, int max) {
        String clean = value == null ? "" : value.strip();
        if (clean.length() <= max) return clean;
        int end = clean.lastIndexOf(' ', max);
        return clean.substring(0, end < 1 ? max : end).stripTrailing();
    }
    private static long elapsedMillis(long started) {
        return java.util.concurrent.TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
    }
}
