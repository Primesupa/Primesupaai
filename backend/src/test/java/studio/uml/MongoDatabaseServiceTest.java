package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class MongoDatabaseServiceTest {
    @Test
    void disabledDatabaseIsSafeAndReportsUnavailable() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            assertFalse(database.isConfigured());
            assertFalse(database.ping());
        }
    }

    @Test
    void rejectsNonMongoConnectionStringsWithoutEchoingInput() {
        IllegalArgumentException error = assertThrows(IllegalArgumentException.class,
            () -> new MongoDatabaseService("https://example.invalid/secret", "primesupa"));
        assertEquals("MONGODB_URI must be a MongoDB connection URI.", error.getMessage());
    }

    @Test
    void schemaInitializationFailsClosedWhenDatabaseIsDisabled() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            IllegalStateException error = assertThrows(IllegalStateException.class, database::initializeSchema);
            assertEquals("MongoDB is not configured.", error.getMessage());
        }
    }
}
