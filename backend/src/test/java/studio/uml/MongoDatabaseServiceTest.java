package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import com.mongodb.MongoClientSettings;
import org.bson.BsonDocument;
import org.bson.BsonDocumentReader;
import org.bson.BsonDocumentWriter;
import org.bson.codecs.Codec;
import org.bson.codecs.DecoderContext;
import org.bson.codecs.EncoderContext;
import org.bson.Document;
import org.bson.codecs.configuration.CodecRegistry;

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

    @Test
    void imageBytesSurviveMongoBsonBinaryRoundTrip() {
        byte[] expected = new byte[] {0, 1, 2, 17, 64, (byte) 0xFE, (byte) 0xFF};
        Document stored = new Document("_id", "image-id").append("data", expected);
        CodecRegistry registry = MongoClientSettings.getDefaultCodecRegistry();
        Codec<Document> codec = registry.get(Document.class);
        BsonDocument bson = new BsonDocument();
        codec.encode(new BsonDocumentWriter(bson), stored, EncoderContext.builder().build());

        Document decoded = codec.decode(new BsonDocumentReader(bson), DecoderContext.builder().build());
        assertInstanceOf(org.bson.types.Binary.class, decoded.get("data"));
        assertArrayEquals(expected, MongoDatabaseService.imageData(decoded));
    }

    @Test
    void messageFeedbackFilterRequiresOwnerConversationAndAssistantMessage() {
        CodecRegistry registry = MongoClientSettings.getDefaultCodecRegistry();
        BsonDocument filter = MongoDatabaseService.messageFeedbackFilter("owner-a", "chat-a", "message-a")
            .toBsonDocument(BsonDocument.class, registry);
        String json = filter.toJson();
        assertTrue(json.contains("owner-a"));
        assertTrue(json.contains("chat-a"));
        assertTrue(json.contains("message-a"));
        assertTrue(json.contains("assistant"));
        assertFalse(json.contains("owner-b"));
    }

    @Test
    void imageLookupAndChatDeletionFiltersAreAlwaysOwnerScoped() {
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
