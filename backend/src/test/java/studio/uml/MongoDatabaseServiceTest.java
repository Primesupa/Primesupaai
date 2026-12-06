package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import com.mongodb.MongoClientSettings;
import org.bson.BsonDocument;
import org.bson.BsonType;
import org.bson.codecs.configuration.CodecRegistry;

class MongoDatabaseServiceTest {
    @Test
    void disabledDatabaseIsSafeAndReportsUnavailable() {
        try (MongoDatabaseService database = MongoDatabaseService.disabled()) {
            assertFalse(database.isConfigured());
            assertFalse(database.ping());
            
    @Test void imageLookupAndChatDeletionFiltersAreAlwaysOwnerScoped() {
        CodecRegistry registry = MongoClientSettings.getDefaultCodecRegistry();
        BsonDocument lookup = MongoDatabaseService.imageOwnerFilter("owner-a", "11111111-1111-4111-8111-111111111111")
            .toBsonDocument(BsonDocument.class, registry);
        String lookupJson = lookup.toJson();
        assertTrue(lookupJson.contains("owner-a"));
        assertTrue(lookupJson.contains("11111111-1111-4111-8111-111111111111"));
        BsonDocument deletion = MongoDatabaseService.imagesForChatFilter("owner-a", "chat-a")
            .toBsonDocument(BsonDocument.class, registry);
        String deletionJson = deletion.toJson();
        assertTrue(deletionJson.contains("owner-a"));
        assertTrue(deletionJson.contains("chat-a"));
        assertFalse(deletionJson.contains("owner-b"));
    }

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
