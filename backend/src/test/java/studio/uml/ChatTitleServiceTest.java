package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class ChatTitleServiceTest {
    private static final Executor DIRECT = Runnable::run;
    @AfterEach void clearLimits() { ChatTitleService.clearRateLimitsForTests(); }

    @Test void promptTruncatesInputsAndIncludesLanguageInstruction() {
        var prompt = ChatTitleService.buildPrompt("ع".repeat(700), "R".repeat(800));
        assertTrue(prompt.systemInstruction().contains("at most 6 words"));
        assertTrue(prompt.systemInstruction().contains("same language as the user's message"));
        assertTrue(prompt.systemInstruction().contains("Name the topic, not the greeting"));
        assertTrue(prompt.userContent().contains("ع".repeat(500)));
        assertFalse(prompt.userContent().contains("ع".repeat(501)));
        assertTrue(prompt.userContent().endsWith("R".repeat(500)));
    }

    @Test void sanitiserCleansQuotesMarkdownPrefixNewlinesAndHtml() {
        assertEquals("Library system design",
            ChatTitleService.sanitizeTitle("  \"**Title: Library system design**\"\n", "fallback"));
        assertEquals("Secure API architecture",
            ChatTitleService.sanitizeTitle("<b>Title:</b> `Secure API architecture`", "fallback"));
        assertFalse(ChatTitleService.sanitizeTitle("<script>alert(1)</script>", "Library modelling").contains("<"));
    }

    @Test void sanitiserCutsAtWordBoundaryAndFallsBackForEmptyAndGeneric() {
        assertEquals(30, ChatTitleService.sanitizeTitle("A".repeat(30) + " " + "B".repeat(40), "fallback").length());
        assertEquals("Library system", ChatTitleService.sanitizeTitle("", "Library system"));
        assertEquals("Library system", ChatTitleService.sanitizeTitle("New chat", "Library system"));
        assertEquals("Library system", ChatTitleService.sanitizeTitle("Conversation", "Library system"));
        assertEquals("Library system", ChatTitleService.sanitizeTitle("Chat", "Library system"));
        assertEquals("Library system", ChatTitleService.sanitizeTitle("Hello", "Library system"));
    }

    @Test void skipsUserRenamesSecretsAndFileAnalysis() {
        InMemoryStore store = new InMemoryStore();
        store.source = "user";
        AtomicInteger calls = new AtomicInteger();
        ChatTitleService service = new ChatTitleService(store, prompt -> { calls.incrementAndGet(); return "Topic"; }, DIRECT);
        service.schedule("owner-user", "chat", "Explain UML", "A class diagram models...", "Explain UML", false);
        store.source = "auto-first-message";
        service.schedule("owner-secret", "chat", "My API key: abcdefghijklmnopqrstuvwxyz", "It is a credential.", "API key", false);
        service.schedule("owner-file", "chat", "Please analyze the attached files.", "The document contains...", "Attached files", true);
        assertEquals(0, calls.get());
        assertTrue(store.skipped >= 2);
    }

    @Test void failed429DoesNotEscapeAndRetriesOnlyOnce() {
        InMemoryStore store = new InMemoryStore();
        AtomicInteger calls = new AtomicInteger();
        ChatTitleService service = new ChatTitleService(store, prompt -> {
            if (calls.incrementAndGet() == 1) throw new IllegalStateException("GEMINI_429");
            return "Library management design";
        }, DIRECT);
        assertDoesNotThrow(() -> service.schedule("owner-retry", "chat", "Build a library management system",
            "We can model books, members and loans.", "Build a library management system", false));
        assertEquals(1, store.attempts);
        assertEquals("Build a library management system", store.title);
        service.schedule("owner-retry", "chat", "Build a library management system",
            "We can model books, members and loans.", "Build a library management system", false);
        assertEquals(2, calls.get());
        assertEquals("Library management design", store.title);
        service.schedule("owner-retry", "chat", "Build a library management system", "Later reply.",
            "Build a library management system", false);
        assertEquals(2, calls.get());
    }

    @Test void limitsEachUserToThirtyRequestsPerHour() {
        for (int i=0;i<30;i++) assertTrue(ChatTitleService.allowRequest("limited-owner", 1000L+i));
        assertFalse(ChatTitleService.allowRequest("limited-owner", 2000L));
        assertTrue(ChatTitleService.allowRequest("other-owner", 2000L));
        assertTrue(ChatTitleService.allowRequest("limited-owner", 3_601_001L));
    }

    @Test void chatListIncludesStoredAiTitleAndSource() {
        var item = ChatServer.conversationListItem(new org.bson.Document("_id", "chat-id")
            .append("title", "Library system design").append("titleSource", "ai")
            .append("lastActivityAt", new java.util.Date(1000L)).append("mode", "general"));
        assertEquals("Library system design", item.path("title").asText());
        assertEquals("ai", item.path("titleSource").asText());
    }

    private static final class InMemoryStore implements ChatTitleService.Store {
        String source="auto-first-message", title="Build a library management system";
        int attempts, skipped; boolean inProgress;
        public boolean canGenerateTitle(String owner,String chat,int max) {
            return !"user".equals(source) && !"ai".equals(source) && !inProgress && attempts<max;
        }
        public boolean claimTitleGeneration(String owner,String chat,int max) {
            if ("user".equals(source)||"ai".equals(source)||inProgress||attempts>=max)return false;
            attempts++;inProgress=true;return true;
        }
        public void completeTitleGeneration(String owner,String chat,String value,String next,boolean exhausted) {
            title=value;source=next;inProgress=false;if(exhausted)attempts=2;
        }
        public void failTitleGeneration(String owner,String chat){inProgress=false;}
        public void skipTitleGeneration(String owner,String chat){skipped++;attempts=2;}
    }
}
