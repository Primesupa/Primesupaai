package studio.uml;

import com.mongodb.ConnectionString;
import com.mongodb.MongoClientSettings;
import com.mongodb.MongoException;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.mongodb.client.MongoDatabase;
import com.mongodb.client.model.IndexOptions;
import com.mongodb.client.model.Indexes;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.model.Filters;
import com.mongodb.client.model.Updates;
import com.mongodb.client.model.UpdateOptions;
import com.mongodb.client.model.FindOneAndUpdateOptions;
import com.mongodb.client.model.ReturnDocument;
import com.mongodb.client.model.Sorts;
import org.bson.types.ObjectId;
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
        db.getCollection("users").createIndex(Indexes.ascending("googleSub"),
            new IndexOptions().unique(true).sparse(true).name("users_google_sub_unique"));
        db.getCollection("sessions").createIndex(Indexes.ascending("tokenHash"),
            new IndexOptions().unique(true).name("sessions_token_hash_unique"));
        db.getCollection("sessions").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("sessions_expiry_ttl"));
        db.getCollection("pending_registrations").createIndex(Indexes.ascending("email"),
            new IndexOptions().unique(true).name("pending_registrations_email_unique"));
        db.getCollection("pending_registrations").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("pending_registrations_expiry_ttl"));
        db.getCollection("email_challenges").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("email_challenges_expiry_ttl"));
        db.getCollection("captcha_challenges").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("captcha_challenges_expiry_ttl"));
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
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("actions_expiry_ttl"));
        db.getCollection("audit_events").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("createdAt")),
            new IndexOptions().name("audit_owner_created"));
        schemaReady = true;
    }


    public void saveCaptchaChallenge(String signature, java.util.Date expiresAt) {
        collection("captcha_challenges").insertOne(new Document("_id", signature).append("expiresAt", expiresAt));
    }

    public boolean consumeCaptchaChallenge(String signature) {
        return collection("captcha_challenges").deleteOne(Filters.and(
            Filters.eq("_id", signature), Filters.gt("expiresAt", new java.util.Date()))).getDeletedCount() == 1;
    }

    public void createUser(Document user) {
        collection("users").insertOne(user);
    }

    public void savePendingRegistration(Document pending) {
        collection("pending_registrations").replaceOne(Filters.eq("email", pending.getString("email")),
            pending, new com.mongodb.client.model.ReplaceOptions().upsert(true));
    }

    public Document findPendingRegistration(String email) {
        return collection("pending_registrations").find(Filters.eq("email", email)).first();
    }

    public void deletePendingRegistration(String email) {
        collection("pending_registrations").deleteOne(Filters.eq("email", email));
    }

    public void saveEmailChallenge(Document challenge) {
        collection("email_challenges").replaceOne(Filters.eq("_id", challenge.getString("_id")),
            challenge, new com.mongodb.client.model.ReplaceOptions().upsert(true));
    }

    public Document findEmailChallenge(String email, String purpose) {
        return collection("email_challenges").find(Filters.eq("_id", email + ":" + purpose)).first();
    }

    public int incrementEmailChallengeAttempts(String email, String purpose) {
        Document updated = collection("email_challenges").findOneAndUpdate(
            Filters.eq("_id", email + ":" + purpose), Updates.inc("attempts", 1),
            new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER));
        return updated == null ? Integer.MAX_VALUE : updated.getInteger("attempts", 0);
    }

    public boolean consumeEmailChallenge(String email, String purpose, String expectedHash) {
        return collection("email_challenges").deleteOne(Filters.and(
            Filters.eq("_id", email + ":" + purpose), Filters.eq("codeHash", expectedHash),
            Filters.gt("expiresAt", new java.util.Date()))).getDeletedCount() == 1;
    }

    public void deleteEmailChallenge(String email, String purpose) {
        collection("email_challenges").deleteOne(Filters.eq("_id", email + ":" + purpose));
    }

    public void markEmailVerified(String userId) {
        collection("users").updateOne(Filters.eq("_id", userId),
            Updates.combine(Updates.set("emailVerified", true), Updates.set("updatedAt", new java.util.Date())));
    }

    public void updatePassword(String userId, String salt, String hash, int iterations) {
        collection("users").updateOne(Filters.eq("_id", userId), Updates.combine(
            Updates.set("passwordSalt", salt), Updates.set("passwordHash", hash),
            Updates.set("passwordIterations", iterations), Updates.set("updatedAt", new java.util.Date())));
        collection("sessions").deleteMany(Filters.eq("ownerId", userId));
    }


    public Document findUserByEmail(String email) {
        return collection("users").find(Filters.eq("email", email)).first();
    }

    public Document findUserByGoogleSub(String googleSub) {
        return collection("users").find(Filters.eq("googleSub", googleSub)).first();
    }

    public void linkGoogleIdentity(String userId, String googleSub, String name, String picture) {
        Document current = findUserById(userId);
        var changes = new java.util.ArrayList<org.bson.conversions.Bson>();
        changes.add(Updates.set("googleSub", googleSub));
        changes.add(Updates.set("picture", picture));
        changes.add(Updates.set("emailVerified", true));
        changes.add(Updates.set("updatedAt", new java.util.Date()));
        if (current == null || !Boolean.TRUE.equals(current.getBoolean("displayNameCustom", false)))
            changes.add(Updates.set("displayName", name));
        collection("users").updateOne(Filters.eq("_id", userId), Updates.combine(changes));
    }

    public void updateProfile(String userId, String displayName, String picture) {
        var changes = new java.util.ArrayList<org.bson.conversions.Bson>();
        changes.add(Updates.set("displayName", displayName));
        changes.add(Updates.set("displayNameCustom", true));
        if (picture != null) changes.add(Updates.set("picture", picture));
        changes.add(Updates.set("updatedAt", new java.util.Date()));
        collection("users").updateOne(Filters.eq("_id", userId), Updates.combine(changes));
    }

    public void updateDisplayName(String userId, String displayName) {
        updateProfile(userId, displayName, null);
    }

    public void saveMemory(String ownerId, String content) {
        java.util.Date now = new java.util.Date();
        collection("memories").updateOne(Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("content", content)),
            Updates.combine(Updates.setOnInsert("ownerId", ownerId), Updates.setOnInsert("content", content),
                Updates.setOnInsert("createdAt", now), Updates.set("updatedAt", now)),
            new UpdateOptions().upsert(true));
    }

    public void deleteMemory(String ownerId, String content) {
        collection("memories").deleteOne(Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("content", content)));
    }

    public java.util.List<Document> findMemories(String ownerId, int limit) {
        return collection("memories").find(Filters.eq("ownerId", ownerId))
            .sort(Sorts.descending("updatedAt")).limit(Math.max(1, Math.min(limit, 30)))
            .into(new java.util.ArrayList<>());
    }

    public void createSession(String ownerId, String tokenHash, java.util.Date expiresAt) {
        collection("sessions").insertOne(new Document("_id", java.util.UUID.randomUUID().toString())
            .append("ownerId", ownerId).append("tokenHash", tokenHash)
            .append("createdAt", new java.util.Date()).append("expiresAt", expiresAt));
    }

    public Document findActiveSession(String tokenHash) {
        return collection("sessions").find(Filters.and(Filters.eq("tokenHash", tokenHash),
            Filters.gt("expiresAt", new java.util.Date()))).first();
    }

    public Document findUserById(String userId) {
        return collection("users").find(Filters.eq("_id", userId)).first();
    }

    public void deleteSession(String tokenHash) {
        collection("sessions").deleteOne(Filters.eq("tokenHash", tokenHash));
    }

    private MongoCollection<Document> collection(String name) {
        if (client == null) throw new IllegalStateException("MongoDB is not configured.");
        return database().getCollection(name);
    }

    private MongoDatabase database() {
        return client.getDatabase(databaseName);
    }

    @Override
    public void close() {
        if (client != null) client.close();
    }
}
