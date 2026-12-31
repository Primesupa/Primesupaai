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
public final class MongoDatabaseService implements AutoCloseable, ChatTitleService.Store, UsageQuotaService.Store {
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
        db.getCollection("users").createIndex(Indexes.ascending("githubId"),
            new IndexOptions().unique(true).sparse(true).name("users_github_id_unique"));
        db.getCollection("users").createIndex(Indexes.ascending("discordId"),
            new IndexOptions().unique(true).sparse(true).name("users_discord_id_unique"));
        db.getCollection("oauth_states").createIndex(Indexes.ascending("expiresAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("oauth_states_expiry_ttl"));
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
        db.getCollection("usage_reservations").createIndex(Indexes.ascending("expireAt"),
            new IndexOptions().expireAfter(0L, TimeUnit.SECONDS).name("usage_reservations_expiry_ttl"));
        db.getCollection("usage_reservations").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.ascending("kind"),
                Indexes.descending("createdAt")),
            new IndexOptions().name("usage_reservations_owner_kind_created"));
        db.getCollection("support_tickets").createIndex(Indexes.ascending("ticketId"),
            new IndexOptions().unique(true).name("support_tickets_ticket_id_unique"));
        db.getCollection("support_tickets").createIndex(Indexes.ascending("createdAt"),
            new IndexOptions().expireAfter(365L, TimeUnit.DAYS).name("support_tickets_retention_ttl"));
        db.getCollection("support_tickets").createIndex(
            Indexes.compoundIndex(Indexes.ascending("ownerId"), Indexes.descending("createdAt")),
            new IndexOptions().name("support_tickets_owner_created"));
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
        if (!user.containsKey("role")) user.append("role", "USER");
        if (!user.containsKey("status")) user.append("status", "ACTIVE");
        collection("users").insertOne(user);
    }

    public void ensureOwnerRole(String userId, String ownerEmail) {
        if (userId == null || userId.isBlank() || ownerEmail == null || ownerEmail.isBlank()) return;
        collection("users").updateOne(Filters.and(Filters.eq("_id", userId),
            Filters.eq("email", ownerEmail), Filters.eq("emailVerified", true),
            Filters.ne("role", "SUPER_ADMIN")),
            Updates.combine(Updates.set("role", "SUPER_ADMIN"), Updates.set("updatedAt", new java.util.Date())));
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
            Updates.set("passwordIterations", iterations), Updates.addToSet("authProviders", "password"),
            Updates.set("updatedAt", new java.util.Date())));
        collection("sessions").deleteMany(Filters.eq("ownerId", userId));
    }


    public Document findUserByEmail(String email) {
        return collection("users").find(Filters.eq("email", email)).first();
    }

    public void saveOAuthState(Document state) {
        collection("oauth_states").insertOne(state);
    }

    public Document consumeOAuthState(String stateHash, java.util.Date now) {
        if (stateHash == null || stateHash.isBlank() || now == null) return null;
        return collection("oauth_states").findOneAndDelete(Filters.and(
            Filters.eq("_id", stateHash), Filters.gt("expiresAt", now)));
    }

    public Document findUserByOAuthProvider(String provider, String providerId) {
        if (providerId == null || providerId.isBlank()) return null;
        String field = switch (provider) {
            case "github" -> "githubId";
            case "discord" -> "discordId";
            default -> throw new IllegalArgumentException("Unsupported OAuth provider.");
        };
        return collection("users").find(Filters.eq(field, providerId)).first();
    }

    public Document createOAuthUser(Document account) {
        createUser(account);
        return findUserById(account.getString("_id"));
    }

    public Document linkOAuthIdentity(String userId, String expectedEmail, String provider, String providerId,
                                      String displayName, boolean existingEmailVerified) {
        String field = switch (provider) {
            case "github" -> "githubId";
            case "discord" -> "discordId";
            default -> throw new IllegalArgumentException("Unsupported OAuth provider.");
        };
        if (userId == null || userId.isBlank() || expectedEmail == null || expectedEmail.isBlank()
            || providerId == null || providerId.isBlank()) return null;
        // Revoke first: an unverified pre-registration must lose every existing session
        // before its password credentials are invalidated and the verified identity is linked.
        if (!existingEmailVerified) revokeAllSessions(userId);
        var changes = new java.util.ArrayList<org.bson.conversions.Bson>();
        changes.add(Updates.set(field, providerId));
        changes.add(Updates.set("emailVerified", true));
        changes.add(Updates.addToSet("authProviders", provider));
        changes.add(Updates.set("updatedAt", new java.util.Date()));
        Document current = findUserById(userId);
        if (current == null || !Boolean.TRUE.equals(current.getBoolean("displayNameCustom", false)))
            changes.add(Updates.set("displayName", displayName));
        if (!existingEmailVerified) {
            changes.add(Updates.unset("passwordSalt"));
            changes.add(Updates.unset("passwordHash"));
            changes.add(Updates.unset("passwordIterations"));
        }
        var verification = existingEmailVerified
            ? Filters.eq("emailVerified", true) : Filters.ne("emailVerified", true);
        return collection("users").findOneAndUpdate(
            Filters.and(Filters.eq("_id", userId), Filters.eq("email", expectedEmail), verification), Updates.combine(changes),
            new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER));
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

    /** Plugin state lives on the account record, so account deletion already removes it. */
    public String loadPluginState(String userId) {
        Document user = collection("users").find(Filters.eq("_id", userId)).first();
        return user == null ? null : user.getString("plugins");
    }

    public void savePluginState(String userId, String json) {
        collection("users").updateOne(Filters.eq("_id", userId), Updates.set("plugins", json));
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

    public void insertSupportTicket(Document ticket) {
        collection("support_tickets").insertOne(ticket);
    }

    public java.util.List<Document> listSupportTickets(String ownerId) {
        return collection("support_tickets").find(Filters.eq("ownerId", ownerId))
            .sort(Sorts.descending("createdAt")).into(new java.util.ArrayList<>());
    }

    // OAuth states are browser-bound, contain no account identifier and expire through their TTL index.
    // They are intentionally excluded from per-account deletion so one user cannot invalidate another user's sign-in.
    static java.util.Set<String> nonUserScopedCollections() {
        return java.util.Set.of("oauth_states");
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
        filters.put("usage_counters", Filters.eq("ownerId", ownerId));
        filters.put("usage_reservations", Filters.eq("ownerId", ownerId));
        filters.put("support_tickets", Filters.eq("ownerId", ownerId));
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

    public java.util.List<Document> adminListUsers(String query, int limit) {
        org.bson.conversions.Bson filter = Filters.empty();
        if (query != null && !query.isBlank()) {
            var pattern = java.util.regex.Pattern.compile(java.util.regex.Pattern.quote(query.strip()),
                java.util.regex.Pattern.CASE_INSENSITIVE);
            filter = Filters.or(Filters.regex("email", pattern), Filters.regex("displayName", pattern));
        }
        return collection("users").find(filter)
            .projection(new Document("_id", 1).append("email", 1).append("displayName", 1)
                .append("picture", 1).append("emailVerified", 1).append("role", 1)
                .append("status", 1).append("createdAt", 1).append("updatedAt", 1))
            .sort(Sorts.descending("createdAt")).limit(Math.max(1, Math.min(100, limit)))
            .into(new java.util.ArrayList<>());
    }

    public Document adminUserDetails(String userId, long nowMillis) {
        Document user = collection("users").find(Filters.eq("_id", userId))
            .projection(new Document("email", 1).append("displayName", 1).append("picture", 1)
                .append("emailVerified", 1).append("role", 1).append("status", 1)
                .append("createdAt", 1).append("updatedAt", 1).append("quotaOverrides", 1)).first();
        if (user == null) return null;
        java.time.Instant instant = java.time.Instant.ofEpochMilli(nowMillis);
        long dayStart = instant.atZone(java.time.ZoneOffset.UTC).toLocalDate()
            .atStartOfDay(java.time.ZoneOffset.UTC).toInstant().toEpochMilli();
        Document quotas = new Document();
        for (String kind : java.util.List.of("image", "pdf", "pdf_upload", "transcribe", "transcribe_live")) {
            int windowDefault = "image".equals(kind) ? 5 : "pdf".equals(kind) ? 10 : "pdf_upload".equals(kind) ? 10 : "transcribe_live".equals(kind) ? 40 : 20;
            int dailyDefault = "image".equals(kind) ? 15 : "pdf".equals(kind) ? 30 : 0;
            int windowMinutes = ("pdf_upload".equals(kind) || "transcribe".equals(kind) || "transcribe_live".equals(kind)) ? 1 : 60;
            Document overrides = user.get("quotaOverrides", Document.class);
            Document override = overrides == null ? null : overrides.get(kind, Document.class);
            int windowLimit = override != null && override.get("windowLimit") instanceof Number n
                ? n.intValue() : windowDefault;
            int dailyLimit = override != null && override.get("dailyLimit") instanceof Number n
                ? n.intValue() : dailyDefault;
            long windowStart = nowMillis - windowMinutes * 60_000L;
            var base = Filters.and(Filters.eq("ownerId", userId), Filters.eq("kind", kind),
                Filters.or(Filters.eq("status", "committed"),
                    Filters.and(Filters.eq("status", "reserved"), Filters.gt("expireAt", new java.util.Date(nowMillis)))));
            long windowUsed = collection("usage_reservations").countDocuments(Filters.and(base,
                Filters.gte("createdAt", new java.util.Date(windowStart))));
            long dailyUsed = collection("usage_reservations").countDocuments(Filters.and(base,
                Filters.gte("createdAt", new java.util.Date(dayStart))));
            quotas.append(kind, new Document("windowLimit", windowLimit).append("dailyLimit", dailyLimit)
                .append("windowMinutes", windowMinutes).append("windowUsed", windowUsed).append("dailyUsed", dailyUsed));
        }
        long sessions = collection("sessions").countDocuments(Filters.and(Filters.eq("ownerId", userId),
            Filters.gt("expiresAt", new java.util.Date(nowMillis))));
        user.remove("quotaOverrides");
        return new Document("user", user).append("activeSessions", sessions).append("quotas", quotas);
    }

    public boolean adminUpdateQuota(String userId, String kind, int windowLimit, int dailyLimit) {
        if (!java.util.Set.of("image", "pdf", "pdf_upload", "transcribe").contains(kind)
            || windowLimit < 1 || windowLimit > 500 || dailyLimit < 0 || dailyLimit > 5000) return false;
        var result = collection("users").updateOne(Filters.and(Filters.eq("_id", userId),
            Filters.ne("role", "SUPER_ADMIN")), Updates.combine(
                Updates.set("quotaOverrides." + kind + ".windowLimit", windowLimit),
                Updates.set("quotaOverrides." + kind + ".dailyLimit", dailyLimit),
                Updates.set("updatedAt", new java.util.Date())));
        return result.getMatchedCount() == 1;
    }

    public long adminCountUsers() { return collection("users").countDocuments(); }
    public long adminCountAdmins() { return collection("users").countDocuments(Filters.in("role",
        java.util.List.of("SUPER_ADMIN", "ADMIN", "SUPPORT", "ANALYST"))); }
    public long adminCountActiveSessions(java.util.Date now) {
        return collection("sessions").countDocuments(Filters.gt("expiresAt", now));
    }
    public long adminCountConversations() { return collection("conversations").countDocuments(); }
    public long adminCountImages() { return collection("images").countDocuments(); }
    public long adminCountPdfs() { return collection("pdf_files").countDocuments(); }
    public long adminCountSupportTickets() { return collection("support_tickets").countDocuments(); }

    public boolean adminUpdateRole(String userId, String role) {
        return collection("users").updateOne(Filters.and(Filters.eq("_id", userId),
            Filters.ne("role", "SUPER_ADMIN")), Updates.combine(Updates.set("role", role),
            Updates.set("updatedAt", new java.util.Date()))).getMatchedCount() == 1;
    }

    public boolean adminUpdateStatus(String userId, String status) {
        var result = collection("users").updateOne(Filters.and(Filters.eq("_id", userId),
            Filters.ne("role", "SUPER_ADMIN")), Updates.combine(Updates.set("status", status),
            Updates.set("updatedAt", new java.util.Date())));
        if (result.getMatchedCount() == 1 && "SUSPENDED".equals(status))
            collection("sessions").deleteMany(Filters.eq("ownerId", userId));
        return result.getMatchedCount() == 1;
    }

    public void recordAdminAudit(String actorId, String action, String targetId) {
        collection("audit_events").insertOne(new Document("_id", java.util.UUID.randomUUID().toString())
            .append("ownerId", actorId).append("actorId", actorId).append("action", action)
            .append("targetId", targetId == null ? "" : targetId).append("createdAt", new java.util.Date()));
    }

    public java.util.List<Document> adminListAudit(int limit) {
        return collection("audit_events").find().sort(Sorts.descending("createdAt"))
            .limit(Math.max(1, Math.min(100, limit)))
            .projection(new Document("ownerId", 0)).into(new java.util.ArrayList<>());
    }

    public java.util.List<Document> adminListSupportTickets(int limit) {
        return collection("support_tickets").find().sort(Sorts.descending("createdAt"))
            .limit(Math.max(1, Math.min(100, limit))).into(new java.util.ArrayList<>());
    }

    public Document adminFindSupportTicket(String ticketId) {
        return collection("support_tickets").find(Filters.eq("ticketId", ticketId)).first();
    }

    public Document adminUpdateSupportStatus(String ticketId, String status) {
        return collection("support_tickets").findOneAndUpdate(Filters.eq("ticketId", ticketId),
            Updates.combine(Updates.set("status", status), Updates.set("updatedAt", new java.util.Date())),
            new FindOneAndUpdateOptions().returnDocument(ReturnDocument.BEFORE));
    }

    public void deleteSession(String tokenHash) {
        collection("sessions").deleteOne(Filters.eq("tokenHash", tokenHash));
    }


    /**
     * Atomic quota reservation. Each owner/kind has one counter document. We retain event
     * timestamps instead of fixed start/count buckets because the existing PDF limits and the
     * image hourly limit are rolling windows; fixed buckets would allow boundary bursts.
     * The conditional findOneAndUpdate evaluates the active event count and appends the new
     * reservation in one atomic single-document write, so concurrent requests cannot both take
     * the last slot. IMAGE also updates a separate global counter with its own atomic write.
     */
    @Override
    public UsageQuotaService.Reservation reserve(UsageQuotaService.Kind kind, String ownerId,
            int hourlyLimit, int dailyLimit, int globalDailyCap, long nowMillis) {
        if (kind == null || ownerId == null || ownerId.isBlank()) throw new IllegalArgumentException("Invalid usage reservation.");
        String kindName = kind.name().toLowerCase(java.util.Locale.ROOT);
        Document account = collection("users").find(Filters.eq("_id", ownerId))
            .projection(new Document("role", 1).append("quotaOverrides", 1)).first();
        if (account != null && !"SUPER_ADMIN".equals(account.getString("role"))) {
            Document overrides = account.get("quotaOverrides", Document.class);
            Document override = overrides == null ? null : overrides.get(kindName, Document.class);
            if (override != null) {
                Object window = override.get("windowLimit");
                Object daily = override.get("dailyLimit");
                if (window instanceof Number number && number.intValue() >= 1 && number.intValue() <= 500)
                    hourlyLimit = number.intValue();
                if (daily instanceof Number number && number.intValue() >= 0 && number.intValue() <= 5000)
                    dailyLimit = number.intValue();
            }
        }
        String counterId = kindName + ":" + ownerId;
        String globalId = kindName + ":global";
        java.util.Date now = new java.util.Date(nowMillis);
        java.util.Date leaseExpiry = new java.util.Date(nowMillis + 5L * 60L * 1000L);
        long shortWindow = (kind == UsageQuotaService.Kind.PDF_UPLOAD || kind == UsageQuotaService.Kind.TRANSCRIBE || kind == UsageQuotaService.Kind.TRANSCRIBE_LIVE)
            ? 60_000L : 3_600_000L;
        long hourCutoff = nowMillis - shortWindow;
        long dayCutoff = kind == UsageQuotaService.Kind.IMAGE
            ? java.time.Instant.ofEpochMilli(nowMillis).atZone(java.time.ZoneOffset.UTC)
                .toLocalDate().atStartOfDay(java.time.ZoneOffset.UTC).toInstant().toEpochMilli()
            : nowMillis - 86_400_000L;
        UsageQuotaService.Reservation reservation = UsageQuotaService.newReservation(kind, ownerId);
        Document event = new Document("reservationId", reservation.reservationId())
            .append("createdAt", now).append("status", "reserved").append("expiresAt", leaseExpiry);
        MongoCollection<Document> counters = collection("usage_counters");
        ensureUsageCounter(counters, counterId, ownerId, kindName);
        java.util.List<org.bson.conversions.Bson> conditions = new java.util.ArrayList<>();
        if (hourlyLimit > 0) conditions.add(new Document("$lt",
            java.util.List.of(activeUsageCount("hourEvents", hourCutoff, nowMillis), hourlyLimit)));
        if (dailyLimit > 0) conditions.add(new Document("$lt",
            java.util.List.of(activeUsageCount("dayEvents", dayCutoff, nowMillis), dailyLimit)));
        Document ownerFilter = new Document("_id", counterId)
            .append("$expr", new Document("$and", conditions));
        Document ownerUpdate = new Document("hourEvents",
            appendActiveUsageEvent("hourEvents", hourCutoff, nowMillis, event));
        if (dailyLimit > 0) ownerUpdate.append("dayEvents",
            appendActiveUsageEvent("dayEvents", dayCutoff, nowMillis, event));
        Document updated = counters.findOneAndUpdate(ownerFilter,
            java.util.List.of(new Document("$set", ownerUpdate)),
            new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER));
        if (updated == null) throw usageQuotaExceeded(kind, ownerId, counterId, globalId,
            hourlyLimit, dailyLimit, globalDailyCap, nowMillis, hourCutoff, dayCutoff);

        boolean globalReserved = false;
        try {
            if (kind == UsageQuotaService.Kind.IMAGE && globalDailyCap > 0) {
                ensureUsageCounter(counters, globalId, "global", kindName);
                Document globalFilter = new Document("_id", globalId).append("$expr",
                    new Document("$lt", java.util.List.of(activeUsageCount("dayEvents", dayCutoff, nowMillis), globalDailyCap)));
                Document globalUpdate = new Document("dayEvents",
                    appendActiveUsageEvent("dayEvents", dayCutoff, nowMillis, event));
                if (counters.findOneAndUpdate(globalFilter,
                    java.util.List.of(new Document("$set", globalUpdate)),
                    new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER)) == null) {
                    removeUsageEvent(counters, counterId, reservation.reservationId());
                    throw new UsageQuotaService.QuotaExceededException(
                        "Image creation is at its daily capacity. It resets at 00:00 UTC.");
                }
                globalReserved = true;
            }
            collection("usage_reservations").insertOne(new Document("_id", reservation.reservationId())
                .append("ownerId", ownerId).append("kind", kindName).append("createdAt", now)
                .append("status", "reserved").append("reservationId", reservation.reservationId())
                .append("expireAt", leaseExpiry));
            return reservation;
        } catch (UsageQuotaService.QuotaExceededException limited) {
            throw limited;
        } catch (RuntimeException failure) {
            removeUsageEvent(counters, counterId, reservation.reservationId());
            if (globalReserved) removeUsageEvent(counters, globalId, reservation.reservationId());
            throw failure;
        }
    }

    private static void ensureUsageCounter(MongoCollection<Document> counters, String id,
                                           String ownerId, String kind) {
        try {
            counters.updateOne(Filters.eq("_id", id), Updates.combine(
                Updates.setOnInsert("_id", id), Updates.setOnInsert("ownerId", ownerId),
                Updates.setOnInsert("kind", kind), Updates.setOnInsert("hourEvents", java.util.List.of()),
                Updates.setOnInsert("dayEvents", java.util.List.of())), new UpdateOptions().upsert(true));
        } catch (com.mongodb.MongoWriteException duplicate) {
            if (duplicate.getError().getCode() != 11000) throw duplicate;
        }
    }

    private static Document activeUsageEvents(String field, long cutoffMillis, long nowMillis) {
        Document activeLease = new Document("$or", java.util.List.of(
            new Document("$eq", java.util.List.of("$event.status", "committed")),
            new Document("$gt", java.util.List.of("$event.expiresAt", new java.util.Date(nowMillis)))));
        Document condition = new Document("$and", java.util.List.of(
            new Document("$gte", java.util.List.of("$event.createdAt", new java.util.Date(cutoffMillis))),
            activeLease));
        return new Document("$filter", new Document("input",
            new Document("$ifNull", java.util.List.of("$" + field, java.util.List.of())))
            .append("as", "event").append("cond", condition));
    }

    private static Document activeUsageCount(String field, long cutoffMillis, long nowMillis) {
        return new Document("$size", activeUsageEvents(field, cutoffMillis, nowMillis));
    }

    private static Document appendActiveUsageEvent(String field, long cutoffMillis, long nowMillis, Document event) {
        return new Document("$concatArrays",
            java.util.List.of(activeUsageEvents(field, cutoffMillis, nowMillis), java.util.List.of(event)));
    }

    private UsageQuotaService.QuotaExceededException usageQuotaExceeded(UsageQuotaService.Kind kind,
            String ownerId, String counterId, String globalId, int hourlyLimit, int dailyLimit,
            int globalDailyCap, long nowMillis, long hourCutoff, long dayCutoff) {
        if (kind == UsageQuotaService.Kind.IMAGE) {
            MongoCollection<Document> counters = collection("usage_counters");
            Document counter = counters.find(Filters.eq("_id", counterId)).first();
            long hourly = countActiveEvents(counter, "hourEvents", hourCutoff, nowMillis);
            if (hourly >= hourlyLimit) {
                long oldest = oldestActiveEvent(counter, "hourEvents", hourCutoff, nowMillis);
                long remaining = Math.max(1L, oldest + 3_600_000L - nowMillis);
                long minutes = Math.max(1L, (remaining + 59_999L) / 60_000L);
                return new UsageQuotaService.QuotaExceededException("You’ve reached your image limit for this hour. It resets in "
                    + minutes + (minutes == 1 ? " minute." : " minutes."));
            }
            if (countActiveEvents(counter, "dayEvents", dayCutoff, nowMillis) >= dailyLimit)
                return new UsageQuotaService.QuotaExceededException("You’ve reached your image limit for today. It resets at 00:00 UTC.");
            Document global = counters.find(Filters.eq("_id", globalId)).first();
            if (countActiveEvents(global, "dayEvents", dayCutoff, nowMillis) >= globalDailyCap)
                return new UsageQuotaService.QuotaExceededException("Image creation is at its daily capacity. It resets at 00:00 UTC.");
        }
        return new UsageQuotaService.QuotaExceededException(UsageQuotaService.quotaMessage(kind));
    }

    private static long countActiveEvents(Document counter, String field, long cutoff, long now) {
        if (counter == null) return 0;
        java.util.List<Document> events = counter.getList(field, Document.class, java.util.List.of());
        return events.stream().filter(event -> {
            java.util.Date created = event.getDate("createdAt");
            java.util.Date expiry = event.getDate("expiresAt");
            return created != null && created.getTime() >= cutoff
                && ("committed".equals(event.getString("status")) || (expiry != null && expiry.getTime() > now));
        }).count();
    }

    private static long oldestActiveEvent(Document counter, String field, long cutoff, long now) {
        if (counter == null) return now;
        return counter.getList(field, Document.class, java.util.List.of()).stream()
            .filter(event -> {
                java.util.Date created = event.getDate("createdAt");
                java.util.Date expiry = event.getDate("expiresAt");
                return created != null && created.getTime() >= cutoff
                    && ("committed".equals(event.getString("status")) || (expiry != null && expiry.getTime() > now));
            }).map(event -> event.getDate("createdAt").getTime()).min(Long::compareTo).orElse(now);
    }

    @Override
    public void commit(UsageQuotaService.Reservation reservation, long nowMillis) {
        String kind = reservation.kind().name().toLowerCase(java.util.Locale.ROOT);
        MongoCollection<Document> counters = collection("usage_counters");
        markUsageEventCommitted(counters, kind + ":" + reservation.ownerId(), reservation.reservationId());
        if (reservation.kind() == UsageQuotaService.Kind.IMAGE)
            markUsageEventCommitted(counters, kind + ":global", reservation.reservationId());
        var result = collection("usage_reservations").updateOne(
            Filters.and(Filters.eq("_id", reservation.reservationId()), Filters.eq("status", "reserved")),
            Updates.combine(Updates.set("status", "committed"),
                Updates.set("expireAt", new java.util.Date(nowMillis + 48L * 60L * 60L * 1000L))));
        if (result.getMatchedCount() != 1)
            throw new IllegalStateException("Usage reservation expired before it could be committed.");
    }

    private static void markUsageEventCommitted(MongoCollection<Document> counters, String counterId, String reservationId) {
        Document mapped = new Document("$map", new Document("input",
            new Document("$ifNull", java.util.List.of("$hourEvents", java.util.List.of())))
            .append("as", "event").append("in", new Document("$cond", java.util.List.of(
                new Document("$eq", java.util.List.of("$event.reservationId", reservationId)),
                new Document("$mergeObjects", java.util.List.of("$event", new Document("status", "committed"))),
                "$event"))));
        Document dayMapped = new Document("$map", new Document("input",
            new Document("$ifNull", java.util.List.of("$dayEvents", java.util.List.of())))
            .append("as", "event").append("in", new Document("$cond", java.util.List.of(
                new Document("$eq", java.util.List.of("$event.reservationId", reservationId)),
                new Document("$mergeObjects", java.util.List.of("$event", new Document("status", "committed"))),
                "$event"))));
        counters.updateOne(Filters.eq("_id", counterId),
            java.util.List.of(new Document("$set", new Document("hourEvents", mapped).append("dayEvents", dayMapped))));
    }

    @Override
    public void release(UsageQuotaService.Reservation reservation, long nowMillis) {
        String kind = reservation.kind().name().toLowerCase(java.util.Locale.ROOT);
        MongoCollection<Document> counters = collection("usage_counters");
        removeUsageEvent(counters, kind + ":" + reservation.ownerId(), reservation.reservationId());
        if (reservation.kind() == UsageQuotaService.Kind.IMAGE)
            removeUsageEvent(counters, kind + ":global", reservation.reservationId());
        collection("usage_reservations").deleteOne(Filters.and(
            Filters.eq("_id", reservation.reservationId()), Filters.eq("status", "reserved")));
    }

    private static void removeUsageEvent(MongoCollection<Document> counters, String counterId, String reservationId) {
        Document hour = new Document("$filter", new Document("input",
            new Document("$ifNull", java.util.List.of("$hourEvents", java.util.List.of())))
            .append("as", "event").append("cond",
                new Document("$ne", java.util.List.of("$event.reservationId", reservationId))));
        Document day = new Document("$filter", new Document("input",
            new Document("$ifNull", java.util.List.of("$dayEvents", java.util.List.of())))
            .append("as", "event").append("cond",
                new Document("$ne", java.util.List.of("$event.reservationId", reservationId))));
        counters.updateOne(Filters.eq("_id", counterId),
            java.util.List.of(new Document("$set", new Document("hourEvents", hour).append("dayEvents", day))));
    }

    @Override
    public long countToday(UsageQuotaService.Kind kind, String ownerId, long midnightUtcMillis, long nowMillis) {
        String kindName = kind.name().toLowerCase(java.util.Locale.ROOT);
        var filters = new java.util.ArrayList<org.bson.conversions.Bson>();
        filters.add(Filters.eq("ownerId", ownerId));
        filters.add(Filters.eq("kind", kindName));
        filters.add(Filters.gte("createdAt", new java.util.Date(midnightUtcMillis)));
        if (kind == UsageQuotaService.Kind.PDF) filters.add(Filters.eq("status", "committed"));
        else filters.add(Filters.or(Filters.eq("status", "committed"),
            Filters.and(Filters.eq("status", "reserved"), Filters.gt("expireAt", new java.util.Date(nowMillis)))));
        return collection("usage_reservations").countDocuments(Filters.and(filters));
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
