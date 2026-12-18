package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

class AccountDeletionInventoryTest {
    @Test
    void deletionCoversEveryAccountAndUserScopedCollection() {
        var filters = MongoDatabaseService.accountDeletionFilters("owner-123", "person@example.test");
        assertEquals(Set.of(
            "users", "sessions", "conversations", "messages", "memories", "images", "pdf_files",
            "pdf_generation_quota", "support_tickets", "pending_actions", "audit_events", "chat_locks",
            "pending_registrations", "email_challenges", "usage_counters", "usage_reservations"
        ), filters.keySet());
        assertTrue(filters.containsKey("usage_counters"), "All live and final transcription quota counters are owner scoped and deleted.");
        assertTrue(filters.containsKey("usage_reservations"), "All live and final transcription reservations are owner scoped and deleted.");
        assertTrue(filters.values().stream().allMatch(java.util.Objects::nonNull));
        assertTrue(MongoDatabaseService.accountDeletionFilters("", "person@example.test").isEmpty());
    }

    @Test
    void everyMongoCollectionIsExplicitlyCoveredByTheAccountDeletionInventory() throws Exception {
        String source = Files.readString(Path.of("src/main/java/studio/uml/MongoDatabaseService.java"));
        Matcher matcher = Pattern.compile("(?:collection|getCollection)\\(\\\"([^\\\"]+)\\\"\\)").matcher(source);
        Set<String> discovered = new TreeSet<>();
        while (matcher.find()) discovered.add(matcher.group(1));
        Set<String> expected = Set.of(
            "audit_events", "chat_locks", "conversations", "email_challenges", "images", "memories",
            "messages", "oauth_states", "pdf_files", "pdf_generation_quota", "support_tickets", "pending_actions", "pending_registrations",
            "sessions", "usage_counters", "usage_reservations", "users"
        );
        assertEquals(Set.of("oauth_states"), MongoDatabaseService.nonUserScopedCollections(),
            "Non-user-scoped collections must be explicitly classified and reviewed");
        assertEquals(expected, discovered, "A new Mongo collection must be reviewed and classified");
        Set<String> userScoped = new TreeSet<>(expected);
        userScoped.removeAll(MongoDatabaseService.nonUserScopedCollections());
        assertEquals(userScoped, MongoDatabaseService.accountDeletionFilters("owner-123", "person@example.test").keySet());
    }

    @Test
    void deletionConfirmationMustMatchTheTypedWordExactly() {
        assertTrue(MongoDatabaseService.accountDeletionConfirmationMatches("DELETE"));
        assertFalse(MongoDatabaseService.accountDeletionConfirmationMatches("delete"));
        assertFalse(MongoDatabaseService.accountDeletionConfirmationMatches("DELETE "));
        assertFalse(MongoDatabaseService.accountDeletionConfirmationMatches(null));
    }
}
