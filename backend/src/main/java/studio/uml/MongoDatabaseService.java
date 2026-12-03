package studio.uml;

import com.mongodb.ConnectionString;
import com.mongodb.MongoException;
import com.mongodb.MongoClientSettings;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import org.bson.Document;
import java.util.concurrent.TimeUnit;

/**
 * Owns the application's MongoDB Atlas connection.
 * The URI is read only from the server environment and is never logged or returned.
 */
public final class MongoDatabaseService implements AutoCloseable {
    private final MongoClient client;
    private final String databaseName;
    private final boolean configured;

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
            .applyToClusterSettings(builder -> builder.serverSelectionTimeout(5, TimeUnit.SECONDS))
            .build();
        this.client = MongoClients.create(settings);
    }

    public static MongoDatabaseService disabled() {
        return new MongoDatabaseService("", "primesupa");
    }

    public boolean isConfigured() {
        return configured;
    }

    public boolean ping() {
        if (client == null) return false;
        try {
            client.getDatabase(databaseName).runCommand(new Document("ping", 1));
            return true;
        } catch (MongoException | IllegalArgumentException error) {
            return false;
        }
    }

    @Override
    public void close() {
        if (client != null) client.close();
    }
}
