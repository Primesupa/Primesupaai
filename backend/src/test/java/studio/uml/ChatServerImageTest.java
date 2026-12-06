package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.UUID;
import org.bson.Document;
import org.bson.types.Binary;
import org.junit.jupiter.api.Test;

class ChatServerImageTest {
    @Test
    void imageEndpointReturnsStoredBytesOnlyToAnAuthenticatedOwner() throws Exception {
        byte[] expected = new byte[] {0, 3, 9, 27, 64, (byte) 0xFE};
        String imageId = "11111111-1111-4111-8111-111111111111";
        MongoDatabaseService database = new MongoDatabaseService("", "primesupa") {
            @Override public boolean isSchemaReady() { return true; }
            @Override public Document findActiveSession(String tokenHash) {
                return tokenHash == null || tokenHash.isBlank() ? null : new Document("ownerId", "owner-a");
            }
            @Override public Document findUserById(String userId) {
                return "owner-a".equals(userId) ? new Document("_id", "owner-a")
                    .append("email", "owner@example.test").append("displayName", "Owner")
                    .append("emailVerified", true) : null;
            }
            @Override public Document findImage(String ownerId, String requestedId) {
                return "owner-a".equals(ownerId) && imageId.equals(requestedId)
                    ? new Document("_id", imageId).append("contentType", "image/png")
                        .append("data", new Binary(expected))
                    : null;
            }
        };
        AuthService auth = new AuthService(database, "");
        ChatServer server = new ChatServer(null, null, Path.of("."), "", database, auth);
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI imageUri = URI.create("http://127.0.0.1:" + server.boundPort() + "/api/images/" + imageId);
            HttpRequest ownedRequest = HttpRequest.newBuilder(imageUri)
                .header("Cookie", "primesupa_session=valid-test-session").GET().build();
            HttpResponse<byte[]> owned = client.send(ownedRequest, HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(200, owned.statusCode());
            assertEquals("image/png", owned.headers().firstValue("Content-Type").orElse(""));
            assertArrayEquals(expected, owned.body());

            HttpRequest anonymousRequest = HttpRequest.newBuilder(imageUri).GET().build();
            HttpResponse<byte[]> anonymous = client.send(anonymousRequest, HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(404, anonymous.statusCode());
        } finally {
            server.stop();
            database.close();
        }
    }
}
