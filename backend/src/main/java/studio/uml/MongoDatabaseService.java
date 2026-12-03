package studio.uml;

import com.mongodb.ConnectionString;
import com.mongodb.MongoClientSettings;
import com.mongodb.MongoException;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.mongodb.client.MongoDatabase;
import com.mongodb.client.model.IndexOptions;
import com.mongodb.client.model.Indexes;
import org.bson.Document;
import java.util.concurrent.TimeUnit;

/**
 * Owns the application's MongoDB Atlas connection and establishes the
 * indexes required by the account-scoped persistence layer.
 * The URI is read only from the server environment and is never logged or returned.
 */
public final class MongoDatabaseService implements AutoCloseable {
    private final MongoClient client;
    private final String databaseName;
    private final boolean configured;
    private volatile boolean schemaReady;

    public MongoDatabaseService(String uri, String databaseName) {
        String connection = uri == null ? "" : uri.strip();
        this.databaseName = databaseName == null || databaseName.isBlank()
            ? "primesupa" : databaseName.strip();
        this.configured = !connection.isBlank();
        if (!configured) {
            this.client = null;
            return;
        }
        if (!connection.startsWith("mongodb://") && !connection.startsWith("mongodb+srv://")) {
            throw new IllegalArgumentException("MONGODB_URI must be a MongoDB connection URI.");
        }
        MongoClientSettings settings = MongoClientSettings.builder()
            .applyConnectionString(new ConnectionString(connection))
            .applyToClusterSettings(builder -> builder.serverSelectionTimeout(30, TimeUnit.SECONDS))
            .applyToSocketSettings(builder -> builder.connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(15, TimeUnit.SECONDS))
            .applyToConnectionPoolSettings(builder -> builder.maxSize(20)
                .minSize(0).maxWaitTime(10, TimeUnit.SECONDS))
            .build();
        this.client = MongoClients.create(settings);
    }

    public static MongoDatabaseService disabled() {
        return new MongoDatabaseService("", "primesupa");
    }

    public boolean isConfigured() { return configured; }

    public boolean isSchemaReady() { return schemaReady; }

    public boolean ping() {
        if (client == null) return false;
        try {
            database().runCommand(new Document("ping", 1));
            return true;
        } catch (MongoException | IllegalArgumentException error) {
            return false;
        }
    }

    /**
     * Creates only structural indexes; it does not create users or store chat data.
     * Call once during startup before enabling account-owned persistence.
     */
    public void initializeSchema() {
        if (client == null) throw new IllegalStateException("MongoDB is not configured.");
        MongoDatabase db = database();
        db.getCollection("users").createIndex(Indexes.ascending("email"),
            new IndexOptions().unique(true).name("users_email_unique"));
        db.getCollection("sessions").createIndex(Indexes.ascending("tokenHash"),
            new IndexOptions().unique(true).name("sessions_token_hash_unique"));
        db.getCollection("sessions").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0, TimeUnit.SECONDS).name("sessions_expiry_ttl"));
        db.getCollection("conversations").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("updatedAt")),
            new IndexOptions().name("conversations_owner_updated"));
        db.getCollection("messages").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.ascending("conversationId"),
                Indexes.ascending("createdAt")),
            new IndexOptions().name("messages_owner_conversation_created"));
        db.getCollection("memories").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("updatedAt")),
            new IndexOptions().name("memories_owner_updated"));
        db.getCollection("pending_actions").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.ascending("status")),
            new IndexOptions().name("actions_owner_status"));
        db.getCollection("pending_actions").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0, TimeUnit.SECONDS).name("actions_expiry_ttl"));
        db.getCollection("audit_events").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("createdAt")),
            new IndexOptions().name("audit_owner_created"));
        schemaReady = true;
    }

    private MongoDatabase database() {
        return client.getDatabase(databaseName);
    }

    @Override
    public void close() {
        if (client != null) client.close();
    }
}
