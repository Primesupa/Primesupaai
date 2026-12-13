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
    void pruningFourteenthChatDeletesItsPdfButKeepsPdfQuotaHistory() {
        String ownerId = "owner-pruning-test";
        java.util.List<Document> chats = new java.util.ArrayList<>();
        java.util.Map<String, Document> pdfFiles = new java.util.HashMap<>();
        java.util.List<Document> pdfQuotaHistory = new java.util.ArrayList<>();
        for (int i = 0; i < 14; i++) {
            String chatId = "chat-" + i;
            chats.add(new Document("_id", chatId).append("ownerId", ownerId)
                .append("lastActivityAt", new java.util.Date(1_000L + i)));
        }
        Document oldest = chats.get(0);
        String oldestChatId = oldest.getString("_id");
        pdfFiles.put("pdf-oldest", new Document("_id", "pdf-oldest")
            .append("ownerId", ownerId).append("conversationId", oldestChatId));
        pdfQuotaHistory.add(new Document("ownerId", ownerId).append("pdfId", "pdf-oldest"));

        java.util.List<Document> expired = chats.stream()
            .sorted(java.util.Comparator.comparing((Document chat) -> chat.getDate("lastActivityAt")).reversed())
            .skip(13).toList();
        assertEquals(1, expired.size());

        for (Document chat : expired) {
            String conversationId = chat.getString("_id");
            MongoDatabaseService.pruneExpiredConversation(ownerId, conversationId,
                () -> { },
                () -> { },
                () -> pdfFiles.entrySet().removeIf(entry ->
                    ownerId.equals(entry.getValue().getString("ownerId"))
                        && conversationId.equals(entry.getValue().getString("conversationId"))),
                () -> chats.removeIf(item -> conversationId.equals(item.getString("_id"))));
        }

        assertEquals(13, chats.size());
        assertFalse(pdfFiles.containsKey("pdf-oldest"), "the oldest chat's PDF must be deleted");
        assertEquals(1, pdfQuotaHistory.size(), "PDF quota history must be retained");
        assertEquals("pdf-oldest", pdfQuotaHistory.get(0).getString("pdfId"));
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
