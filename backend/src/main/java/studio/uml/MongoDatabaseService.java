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
import org.bson.types.Binary;
import org.bson.BsonType;
import org.bson.Document;
import java.util.concurrent.TimeUnit;

/**
 * Owns the application's MongoDB Atlas connection and establishes the
 * indexes required by the account-scoped persistence layer.
 * The URI is read only from the server environment and is never logged or returned.
 */
public final class MongoDatabaseService implements AutoCloseable, ChatTitleService.Store {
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
            .applyToClusterSettings(builder -> builder.serverSelectionTimeout(12, TimeUnit.SECONDS))
            .applyToSocketSettings(builder -> builder.connectTimeout(8, TimeUnit.SECONDS)
                .readTimeout(12, TimeUnit.SECONDS))
            .applyToConnectionPoolSettings(builder -> builder.maxSize(20)
                .minSize(0).maxWaitTime(5, TimeUnit.SECONDS))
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
        db.getCollection("sessions").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("createdAt")),
            new IndexOptions().name("sessions_owner_created"));
        db.getCollection("sessions").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("sessions_expiry_ttl"));
        db.getCollection("pending_registrations").createIndex(Indexes.ascending("email"),
            new IndexOptions().unique(true).name("pending_registrations_email_unique"));
        db.getCollection("pending_registrations").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("pending_registrations_expiry_ttl"));
        db.getCollection("email_challenges").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("email_challenges_expiry_ttl"));
        db.getCollection("conversations").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("lastActivityAt")),
            new IndexOptions().name("conversations_owner_activity"));
        db.getCollection("messages").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.ascending("conversationId"),
                Indexes.ascending("createdAt")),
            new IndexOptions().name("messages_owner_conversation_created"));
        db.getCollection("memories").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("updatedAt")),
            new IndexOptions().name("memories_owner_updated"));
        deduplicateMemoryKeys(db.getCollection("memories"));
        db.getCollection("memories").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.ascending("key")),
            new IndexOptions().unique(true).partialFilterExpression(Filters.type("key", BsonType.STRING))
                .name("memories_owner_key_unique"));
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


    private static void deduplicateMemoryKeys(MongoCollection<Document> memories) {
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (Document memory : memories.find(Filters.type("key", BsonType.STRING))
            .sort(Sorts.descending("updatedAt"))) {
            String owner = memory.getString("ownerId");
            String key = memory.getString("key");
            if (owner == null || key == null) continue;
            if (!seen.add(owner.length() + ":" + owner + key)) {
                memories.deleteOne(Filters.eq("_id", memory.get("_id")));
            }
        }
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

    public void saveMemory(String ownerId, String key, String content) {
        java.util.Date now = new java.util.Date();
        String normalizedKey = key == null || key.isBlank() ? content.toLowerCase(java.util.Locale.ROOT) : key.strip().toLowerCase(java.util.Locale.ROOT);
        MongoCollection<Document> memories = collection("memories");
        Document existing = memories.find(Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("key", normalizedKey))).first();
        if (existing == null && memories.countDocuments(Filters.eq("ownerId", ownerId)) >= 50) {
            Document oldest = memories.find(Filters.eq("ownerId", ownerId)).sort(Sorts.ascending("updatedAt")).first();
            if (oldest != null) memories.deleteOne(Filters.eq("_id", oldest.get("_id")));
        }
        var filter = Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("key", normalizedKey));
        var changes = Updates.combine(Updates.setOnInsert("_id", java.util.UUID.randomUUID().toString()),
            Updates.setOnInsert("ownerId", ownerId), Updates.setOnInsert("key", normalizedKey),
            Updates.setOnInsert("createdAt", now), Updates.set("content", content), Updates.set("updatedAt", now));
        try { memories.updateOne(filter, changes, new UpdateOptions().upsert(true)); }
        catch (com.mongodb.MongoWriteException duplicate) {
            if (duplicate.getError().getCode() != 11000) throw duplicate;
            memories.updateOne(filter, Updates.combine(Updates.set("content", content), Updates.set("updatedAt", now)));
        }
    }

    public void deleteMemory(String ownerId, String contentOrKey) {
        collection("memories").deleteOne(Filters.and(Filters.eq("ownerId", ownerId),
            Filters.or(Filters.eq("key", contentOrKey.toLowerCase(java.util.Locale.ROOT)),
                Filters.eq("content", contentOrKey))));
    }

    public boolean deleteMemoryMatching(String ownerId, String query) {
        String normalized = query == null ? "" : query.strip();
        if (normalized.isBlank()) return false;
        MongoCollection<Document> memories = collection("memories");
        Document exact = memories.find(Filters.and(Filters.eq("ownerId", ownerId),
            Filters.or(Filters.eq("key", normalized.toLowerCase(java.util.Locale.ROOT)),
                Filters.eq("content", normalized)))).first();
        if (exact == null) {
            for (Document memory : findMemories(ownerId, 50)) {
                String content = memory.getString("content");
                if (content != null && (content.equalsIgnoreCase(normalized)
                    || content.toLowerCase(java.util.Locale.ROOT).contains(normalized.toLowerCase(java.util.Locale.ROOT)))) {
                    exact = memory; break;
                }
            }
        }
        return exact != null && memories.deleteOne(Filters.and(Filters.eq("_id", exact.get("_id")),
            Filters.eq("ownerId", ownerId))).getDeletedCount() == 1;
    }

    public void deleteMemoryById(String ownerId, String memoryId) {
        Object id = ObjectId.isValid(memoryId) ? new ObjectId(memoryId) : memoryId;
        collection("memories").deleteOne(Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("_id", id)));
    }

    public void deleteAllMemories(String ownerId) {
        collection("memories").deleteMany(Filters.eq("ownerId", ownerId));
    }

    public java.util.List<Document> findMemories(String ownerId, int limit) {
        return collection("memories").find(Filters.eq("ownerId", ownerId))
            .sort(Sorts.descending("updatedAt")).limit(Math.max(1, Math.min(limit, 50)))
            .into(new java.util.ArrayList<>());
    }

    public java.util.List<Document> listConversations(String ownerId) {
        return collection("conversations").find(Filters.eq("ownerId", ownerId))
            .sort(Sorts.descending("lastActivityAt")).limit(13)
            .into(new java.util.ArrayList<>());
    }

    public Document findConversation(String ownerId, String conversationId) {
        return collection("conversations").find(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId))).first();
    }

    public java.util.List<Document> findConversationMessages(String ownerId, String conversationId) {
        if (findConversation(ownerId, conversationId) == null) return java.util.List.of();
        return collection("messages").find(Filters.and(Filters.eq("ownerId", ownerId),
            Filters.eq("conversationId", conversationId))).sort(Sorts.ascending("createdAt"))
            .into(new java.util.ArrayList<>());
    }

    static org.bson.conversions.Bson messageFeedbackFilter(String ownerId, String conversationId, String messageId) {
        return Filters.and(Filters.eq("_id", messageId), Filters.eq("ownerId", ownerId),
            Filters.eq("conversationId", conversationId), Filters.eq("role", "assistant"));
    }

    public boolean updateMessageFeedback(String ownerId, String conversationId, String messageId,
                                         String feedback, String reason, String text) {
        if (findConversation(ownerId, conversationId) == null) return false;
        var result = collection("messages").updateOne(
            messageFeedbackFilter(ownerId, conversationId, messageId),
            Updates.combine(Updates.set("feedback", feedback), Updates.set("feedbackReason", reason),
                Updates.set("feedbackText", text), Updates.set("feedbackUpdatedAt", new java.util.Date())));
        return result.getMatchedCount() == 1;
    }

    /** Serializes per-owner creation/pruning across application instances using a MongoDB lease. */
    public void createConversation(Document conversation) {
        String ownerId = conversation.getString("ownerId");
        String lockToken = java.util.UUID.randomUUID().toString();
        MongoCollection<Document> locks = collection("chat_locks");
        try { locks.insertOne(new Document("_id", ownerId).append("ownerId", ownerId)); }
        catch (com.mongodb.MongoWriteException duplicate) {
            if (duplicate.getError().getCode() != 11000) throw duplicate;
        }
        boolean acquired = false;
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
        try {
            while (System.nanoTime() < deadline) {
                java.util.Date now = new java.util.Date();
                Document lock = locks.findOneAndUpdate(Filters.and(Filters.eq("_id", ownerId),
                    Filters.or(Filters.lt("lockUntil", now), Filters.exists("lockUntil", false))),
                    Updates.combine(Updates.set("lockToken", lockToken),
                        Updates.set("lockUntil", new java.util.Date(now.getTime() + 15_000L))),
                    new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER));
                if (lock != null) { acquired = true; break; }
                Thread.sleep(35L);
            }
            if (!acquired) throw new IllegalStateException("Chat history is busy. Please retry.");
            java.util.Date now = new java.util.Date();
            Document latest = collection("conversations").find(Filters.eq("ownerId", ownerId))
                .sort(Sorts.descending("lastActivityAt")).first();
            if (latest != null && latest.get("lastActivityAt") instanceof java.util.Date last
                && !now.after(last)) now = new java.util.Date(last.getTime() + 1L);
            conversation.put("createdAt", now);
            conversation.put("updatedAt", now);
            conversation.put("lastActivityAt", now);
            collection("conversations").insertOne(conversation);
            java.util.List<Document> oldest = collection("conversations").find(Filters.eq("ownerId", ownerId))
                .sort(Sorts.descending("lastActivityAt")).skip(13).into(new java.util.ArrayList<>());
            for (Document expired : oldest) {
                String expiredId = expired.getString("_id");
                pruneExpiredConversation(ownerId, expiredId,
                    () -> collection("messages").deleteMany(Filters.and(Filters.eq("ownerId", ownerId),
                        Filters.eq("conversationId", expiredId))),
                    () -> collection("images").deleteMany(imagesForChatFilter(ownerId, expiredId)),
                    () -> deleteConversationPdfs(ownerId, expiredId),
                    () -> collection("conversations").deleteOne(Filters.and(Filters.eq("_id", expiredId),
                        Filters.eq("ownerId", ownerId))));
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Chat history creation was interrupted.");
        } finally {
            if (acquired) locks.updateOne(Filters.and(Filters.eq("_id", ownerId),
                Filters.eq("lockToken", lockToken)), Updates.unset("lockUntil"));
        }
    }

    public void replaceConversationMessages(String ownerId, String conversationId,
                                            java.util.List<Document> messages, String title) {
        MongoCollection<Document> conversations = collection("conversations");
        Document owned = conversations.find(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId))).first();
        if (owned == null) throw new SecurityException("Conversation not found.");
        collection("messages").deleteMany(Filters.and(Filters.eq("ownerId", ownerId),
            Filters.eq("conversationId", conversationId)));
        if (messages != null && !messages.isEmpty()) collection("messages").insertMany(messages);
        java.util.Date now = new java.util.Date();
        var ownerFilter = Filters.and(Filters.eq("_id", conversationId), Filters.eq("ownerId", ownerId));
        conversations.updateOne(ownerFilter, Updates.combine(
            Updates.set("updatedAt", now), Updates.set("lastActivityAt", now)));
        if (!"user".equals(owned.getString("titleSource")) && !"ai".equals(owned.getString("titleSource"))) {
            conversations.updateOne(Filters.and(ownerFilter,
                Filters.nin("titleSource", java.util.List.of("user", "ai"))),
                Updates.combine(Updates.set("title", title),
                    Updates.set("titleSource", "auto-first-message")));
        }
    }

    @Override public boolean canGenerateTitle(String ownerId, String conversationId, int maximumAttempts) {
        Document chat = findConversation(ownerId, conversationId);
        if (chat == null || "user".equals(chat.getString("titleSource")) || "ai".equals(chat.getString("titleSource"))) return false;
        if (chat.getInteger("titleAttempts", 0) >= maximumAttempts) return false;
        if (Boolean.TRUE.equals(chat.getBoolean("titleGenerationInProgress"))) {
            Object started = chat.get("titleGenerationStartedAt");
            if (started instanceof java.util.Date date && System.currentTimeMillis() - date.getTime() < 15_000L) return false;
        }
        return true;
    }

    @Override public boolean claimTitleGeneration(String ownerId, String conversationId, int maximumAttempts) {
        java.util.Date now = new java.util.Date();
        var filter = Filters.and(Filters.eq("_id", conversationId), Filters.eq("ownerId", ownerId),
            Filters.nin("titleSource", java.util.List.of("user", "ai")),
            Filters.or(Filters.exists("titleAttempts", false), Filters.lt("titleAttempts", maximumAttempts)),
            Filters.or(Filters.ne("titleGenerationInProgress", true),
                Filters.lt("titleGenerationStartedAt", new java.util.Date(now.getTime() - 15_000L))));
        var update = Updates.combine(Updates.inc("titleAttempts", 1),
            Updates.set("titleGenerationInProgress", true), Updates.set("titleGenerationStartedAt", now));
        return collection("conversations").updateOne(filter, update).getModifiedCount() == 1;
    }

    @Override public void completeTitleGeneration(String ownerId, String conversationId, String title,
                                                   String source, boolean exhausted) {
        var updates = new java.util.ArrayList<org.bson.conversions.Bson>();
        updates.add(Updates.set("title", title));
        updates.add(Updates.set("titleSource", source));
        updates.add(Updates.unset("titleGenerationInProgress"));
        updates.add(Updates.unset("titleGenerationStartedAt"));
        if (exhausted) updates.add(Updates.set("titleAttempts", 2));
        collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId), Filters.nin("titleSource", java.util.List.of("user", "ai"))),
            Updates.combine(updates));
    }

    @Override public void failTitleGeneration(String ownerId, String conversationId) {
        collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId), Filters.ne("titleSource", "user")),
            Updates.combine(Updates.unset("titleGenerationInProgress"),
                Updates.unset("titleGenerationStartedAt")));
    }

    @Override public void skipTitleGeneration(String ownerId, String conversationId) {
        collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId), Filters.nin("titleSource", java.util.List.of("user", "ai"))),
            Updates.combine(Updates.set("titleAttempts", 2),
                Updates.unset("titleGenerationInProgress"), Updates.unset("titleGenerationStartedAt")));
    }

    public void setConversationFallbackTitle(String ownerId, String conversationId, String title) {
        collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId), Filters.nin("titleSource", java.util.List.of("user", "ai"))),
            Updates.combine(Updates.set("title", title), Updates.set("titleSource", "auto-first-message")));
    }

    public boolean updateConversationTitleByUser(String ownerId, String conversationId, String title) {
        return collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId)), Updates.combine(Updates.set("title", title),
                Updates.set("titleSource", "user"), Updates.set("titleAttempts", 2),
                Updates.unset("titleGenerationInProgress"), Updates.unset("titleGenerationStartedAt")))
            .getMatchedCount() == 1;
    }

    public void setConversationTitleSeed(String ownerId, String conversationId, String messageId,
                                         boolean clearBranchPending) {
        var updates = new java.util.ArrayList<org.bson.conversions.Bson>();
        updates.add(Updates.set("titleSeedMessageId", messageId));
        if (clearBranchPending) updates.add(Updates.set("branchPending", false));
        collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId), Filters.nin("titleSource", java.util.List.of("user", "ai"))),
            Updates.combine(updates));
    }

    public void updateConversationMode(String ownerId, String conversationId, String mode) {
        Document owned = findConversation(ownerId, conversationId);
        if (owned == null) throw new SecurityException("Conversation not found.");
        collection("conversations").updateOne(Filters.and(Filters.eq("_id", conversationId), Filters.eq("ownerId", ownerId)),
            Updates.set("mode", "american".equals(mode) ? "american" : "general"));
    }

    public boolean deleteConversation(String ownerId, String conversationId) {
        Document owned = findConversation(ownerId, conversationId);
        if (owned == null) return false;
        collection("messages").deleteMany(Filters.and(Filters.eq("ownerId", ownerId),
            Filters.eq("conversationId", conversationId)));
        collection("images").deleteMany(imagesForChatFilter(ownerId, conversationId));
            deleteConversationPdfs(ownerId, conversationId);
        collection("conversations").deleteOne(Filters.and(Filters.eq("_id", conversationId),
            Filters.eq("ownerId", ownerId)));
        return true;
    }

    public long deleteAllConversations(String ownerId) {
        collection("messages").deleteMany(Filters.eq("ownerId", ownerId));
        collection("images").deleteMany(Filters.eq("ownerId", ownerId));
        collection("pdf_files").deleteMany(Filters.eq("ownerId", ownerId));
        return collection("conversations").deleteMany(Filters.eq("ownerId", ownerId)).getDeletedCount();
    }

    static org.bson.conversions.Bson sessionOwnerFilter(String ownerId, String sessionId) {
        return Filters.and(Filters.eq("_id", sessionId), Filters.eq("ownerId", ownerId));
    }

    static boolean shouldTouchSession(java.util.Date lastActiveAt, long nowMillis) {
        return lastActiveAt == null || nowMillis - lastActiveAt.getTime() >= 10L * 60L * 1000L;
    }

    public void touchSession(String tokenHash, java.util.Date now) {
        if (tokenHash == null || tokenHash.isBlank() || now == null) return;
        java.util.Date threshold = new java.util.Date(now.getTime() - 10L * 60L * 1000L);
        collection("sessions").updateOne(Filters.and(Filters.eq("tokenHash", tokenHash),
            Filters.gt("expiresAt", now), Filters.or(Filters.exists("lastActiveAt", false),
                Filters.lt("lastActiveAt", threshold))), Updates.set("lastActiveAt", now));
    }

    public void updateSessionUserAgent(String tokenHash, String userAgent) {
        if (tokenHash == null || tokenHash.isBlank()) return;
        String safe = userAgent == null ? "" : userAgent.substring(0, Math.min(500, userAgent.length()));
        collection("sessions").updateOne(Filters.eq("tokenHash", tokenHash), Updates.set("userAgent", safe));
    }

    public java.util.List<Document> listActiveSessions(String ownerId, java.util.Date now) {
        return collection("sessions").find(Filters.and(Filters.eq("ownerId", ownerId), Filters.gt("expiresAt", now)))
            .projection(new Document("tokenHash", 0).append("ownerId", 0))
            .sort(Sorts.descending("createdAt")).into(new java.util.ArrayList<>());
    }

    public boolean revokeSession(String ownerId, String sessionId) {
        if (ownerId == null || sessionId == null) return false;
        return collection("sessions").deleteOne(sessionOwnerFilter(ownerId, sessionId)).getDeletedCount() == 1;
    }

    public long revokeAllSessions(String ownerId) {
        if (ownerId == null || ownerId.isBlank()) return 0;
        return collection("sessions").deleteMany(Filters.eq("ownerId", ownerId)).getDeletedCount();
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

    /** Returns image bytes from either an in-memory byte[] or MongoDB's decoded BSON Binary value. */
    static byte[] imageData(Document image) {
        if (image == null) return null;
        Object data = image.get("data");
        if (data instanceof byte[] bytes) return bytes;
        if (data instanceof Binary binary) return binary.getData();
        return null;
    }

    public void storeImage(Document image) {
        byte[] bytes = imageData(image);
        if (bytes == null || bytes.length == 0
            || bytes.length > ImageGenerationService.MAX_IMAGE_BYTES) throw new IllegalArgumentException("Invalid image data.");
        collection("images").insertOne(image);
    }
    static org.bson.conversions.Bson imageOwnerFilter(String ownerId, String imageId) {
        return Filters.and(Filters.eq("_id", imageId), Filters.eq("ownerId", ownerId));
    }

    static org.bson.conversions.Bson imagesForChatFilter(String ownerId, String conversationId) {
        return Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("conversationId", conversationId));
    }

    public Document findImage(String ownerId, String imageId) {
        if (ownerId == null || imageId == null || !imageId.matches("[a-fA-F0-9-]{36}")) return null;
        return collection("images").find(imageOwnerFilter(ownerId, imageId)).first();
    }

    public String copyImageToConversation(String ownerId, String sourceImageId, String targetConversationId) {
        Document source = findImage(ownerId, sourceImageId);
        if (source == null || targetConversationId == null || targetConversationId.isBlank()) return null;
        String copiedId = java.util.UUID.randomUUID().toString();
        Document copy = new Document(source);
        copy.put("_id", copiedId);
        copy.put("conversationId", targetConversationId);
        copy.put("createdAt", new java.util.Date());
        collection("images").insertOne(copy);
        return copiedId;
    }


    static byte[] pdfData(Document pdf) {
        if (pdf == null) return null;
        Object data = pdf.get("data");
        if (data instanceof byte[] bytes) return bytes;
        if (data instanceof Binary binary) return binary.getData();
        return null;
    }
    public String storePdf(String ownerId, String conversationId, byte[] bytes, String title, String fileName, int pages) {
        if (ownerId == null || ownerId.isBlank() || conversationId == null || conversationId.isBlank()
            || bytes == null || bytes.length < 5 || bytes.length > 10 * 1024 * 1024
            || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F'
            || pages < 1 || pages > 30) throw new IllegalArgumentException("Invalid PDF.");
        String id = java.util.UUID.randomUUID().toString();
        collection("pdf_files").insertOne(new Document("_id", id).append("ownerId", ownerId)
            .append("conversationId", conversationId).append("data", bytes).append("contentType", "application/pdf")
            .append("title", title).append("fileName", fileName).append("pages", pages)
            .append("size", bytes.length).append("createdAt", new java.util.Date()));
        return id;
    }
    public String copyPdfToConversation(String ownerId, String sourcePdfId, String targetConversationId) {
        Document source = findPdf(ownerId, sourcePdfId);
        if (source == null || targetConversationId == null || targetConversationId.isBlank()) return null;
        String copiedId = java.util.UUID.randomUUID().toString();
        Document copy = new Document(source);
        copy.put("_id", copiedId);
        copy.put("conversationId", targetConversationId);
        copy.put("createdAt", new java.util.Date());
        collection("pdf_files").insertOne(copy);
        return copiedId;
    }
    static org.bson.conversions.Bson pdfOwnerFilter(String ownerId, String id) {
        return Filters.and(Filters.eq("_id", id), Filters.eq("ownerId", ownerId));
    }
    public Document findPdf(String ownerId, String id) {
        if (ownerId == null || id == null || !id.matches("[a-fA-F0-9-]{36}")) return null;
        return collection("pdf_files").find(pdfOwnerFilter(ownerId, id)).first();
    }
    public boolean pdfQuotaAvailable(String ownerId, java.util.Date now) {
        if (ownerId == null || ownerId.isBlank()) return false;
        long hour = now.getTime() - 60L * 60L * 1000L;
        long day = now.getTime() - 24L * 60L * 60L * 1000L;
        long hourly = collection("pdf_generation_quota").countDocuments(Filters.and(Filters.eq("ownerId", ownerId), Filters.gte("createdAt", new java.util.Date(hour))));
        long daily = collection("pdf_generation_quota").countDocuments(Filters.and(Filters.eq("ownerId", ownerId), Filters.gte("createdAt", new java.util.Date(day))));
        return PdfQuotaPolicy.allowed(hourly, daily);
    }
    public long pdfsGeneratedToday(String ownerId, java.util.Date now) {
        if (ownerId == null || ownerId.isBlank() || now == null) return 0;
        java.time.Instant midnight = now.toInstant().atZone(java.time.ZoneOffset.UTC)
            .toLocalDate().atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        return collection("pdf_generation_quota").countDocuments(Filters.and(
            Filters.eq("ownerId", ownerId), Filters.gte("createdAt", java.util.Date.from(midnight))));
    }

    public void recordPdfGeneration(String ownerId, String pdfId) {
        if (ownerId == null || ownerId.isBlank() || pdfId == null || pdfId.isBlank()) throw new IllegalArgumentException("Invalid PDF quota record.");
        collection("pdf_generation_quota").insertOne(new Document("ownerId", ownerId).append("pdfId", pdfId).append("createdAt", new java.util.Date()));
    }
    static void pruneExpiredConversation(String ownerId, String conversationId,
                                         Runnable deleteMessages, Runnable deleteImages,
                                         Runnable deletePdfs, Runnable deleteConversation) {
        if (ownerId == null || ownerId.isBlank() || conversationId == null || conversationId.isBlank()) return;
        deleteMessages.run();
        deleteImages.run();
        deletePdfs.run();
        deleteConversation.run();
    }

    static org.bson.conversions.Bson pdfConversationFilter(String ownerId, String conversationId) {
        return Filters.and(Filters.eq("ownerId", ownerId), Filters.eq("conversationId", conversationId));
    }
    public void deleteConversationPdfs(String ownerId, String conversationId) {
        if (ownerId != null && conversationId != null) collection("pdf_files").deleteMany(pdfConversationFilter(ownerId, conversationId));
    }
    public void deleteUserPdfs(String ownerId) {
        if (ownerId != null && !ownerId.isBlank()) {
            collection("pdf_files").deleteMany(Filters.eq("ownerId", ownerId));
            collection("pdf_generation_quota").deleteMany(Filters.eq("ownerId", ownerId));
        }
    }

    public void deleteConversationImages(String ownerId, String conversationId) {
        if (ownerId != null && conversationId != null) {
            collection("images").deleteMany(imagesForChatFilter(ownerId, conversationId));
            deleteConversationPdfs(ownerId, conversationId);
        }
    }
    public void deleteUserImages(String ownerId) {
        if (ownerId != null && !ownerId.isBlank()) collection("images").deleteMany(Filters.eq("ownerId", ownerId));
    }

    public java.util.List<Document> listGeneratedImageMetadata(String ownerId) {
        return collection("images").find(Filters.eq("ownerId", ownerId))
            .projection(new Document("_id", 0).append("ownerId", 0).append("conversationId", 0).append("data", 0))
            .sort(Sorts.descending("createdAt")).into(new java.util.ArrayList<>());
    }

    public java.util.List<Document> listGeneratedPdfMetadata(String ownerId) {
        return collection("pdf_files").find(Filters.eq("ownerId", ownerId))
            .projection(new Document("_id", 0).append("ownerId", 0).append("conversationId", 0).append("data", 0))
            .sort(Sorts.descending("createdAt")).into(new java.util.ArrayList<>());
    }

    static java.util.Map<String, org.bson.conversions.Bson> accountDeletionFilters(String ownerId, String email) {
        if (ownerId == null || ownerId.isBlank()) return java.util.Map.of();
        var filters = new java.util.LinkedHashMap<String, org.bson.conversions.Bson>();
        filters.put("users", Filters.eq("_id", ownerId));
        filters.put("sessions", Filters.eq("ownerId", ownerId));
        filters.put("conversations", Filters.eq("ownerId", ownerId));
        filters.put("messages", Filters.eq("ownerId", ownerId));
        filters.put("memories", Filters.eq("ownerId", ownerId));
        filters.put("images", Filters.eq("ownerId", ownerId));
        filters.put("pdf_files", Filters.eq("ownerId", ownerId));
        filters.put("pdf_generation_quota", Filters.eq("ownerId", ownerId));
        filters.put("pending_actions", Filters.eq("ownerId", ownerId));
        filters.put("audit_events", Filters.eq("ownerId", ownerId));
        filters.put("chat_locks", Filters.eq("_id", ownerId));
        if (email != null && !email.isBlank()) {
            filters.put("pending_registrations", Filters.eq("email", email));
            filters.put("email_challenges", Filters.regex("_id", "^" + java.util.regex.Pattern.quote(email) + ":"));
        }
        return java.util.Collections.unmodifiableMap(filters);
    }

    public void deleteAccountData(String ownerId) {
        if (ownerId == null || ownerId.isBlank()) return;
        Document user = findUserById(ownerId);
        String email = user == null ? null : user.getString("email");
        var filters = accountDeletionFilters(ownerId, email);
        for (var entry : filters.entrySet()) {
            if ("users".equals(entry.getKey())) continue;
            collection(entry.getKey()).deleteMany(entry.getValue());
        }
        collection("users").deleteOne(filters.get("users"));
    }

    static boolean accountDeletionConfirmationMatches(String confirmation) {
        return "DELETE".equals(confirmation);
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
