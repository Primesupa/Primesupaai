package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Set;
import org.junit.jupiter.api.Test;

class AccountDeletionInventoryTest {
    @Test
    void deletionCoversEveryAccountAndUserScopedCollection() {
        var filters = MongoDatabaseService.accountDeletionFilters("owner-123", "person@example.test");
        assertEquals(Set.of(
            "users", "sessions", "conversations", "messages", "memories", "images", "pdf_files",
            "pdf_generation_quota", "pending_actions", "audit_events", "chat_locks",
            "pending_registrations", "email_challenges"
        ), filters.keySet());
        assertTrue(filters.values().stream().allMatch(java.util.Objects::nonNull));
        assertTrue(MongoDatabaseService.accountDeletionFilters("", "person@example.test").isEmpty());
    }

    @Test
    void deletionConfirmationMustMatchTheTypedWordExactly() {
        assertTrue(MongoDatabaseService.accountDeletionConfirmationMatches("DELETE"));
        assertFalse(MongoDatabaseService.accountDeletionConfirmationMatches("delete"));
        assertFalse(MongoDatabaseService.accountDeletionConfirmationMatches("DELETE "));
        assertFalse(MongoDatabaseService.accountDeletionConfirmationMatches(null));
    }
}
