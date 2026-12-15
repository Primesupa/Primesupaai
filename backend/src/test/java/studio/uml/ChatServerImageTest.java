package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import org.bson.Document;
import org.bson.types.Binary;
import org.junit.jupiter.api.Test;

class ChatServerImageTest {
    @Test
    void recognizesCommonNaturalLanguageImageRequestsIncludingPic() {
        assertTrue(ChatServer.isImageCreationRequest("can u generate me a pic of dinasor"));
        assertTrue(ChatServer.isImageCreationRequest("Please draw a picture of a red fox"));
        assertTrue(ChatServer.isImageCreationRequest("Crée une image d'un paysage"));
        assertFalse(ChatServer.isImageCreationRequest("How do I generate a UML class diagram?"));
        assertFalse(ChatServer.isImageCreationRequest("What makes a good image prompt?"));
    }

    @Test
    void explicitlyRequestedImageIsInvokedEvenWhenGeminiSkipsTheTool() {
        AgentToolRegistry tools = new AgentToolRegistry(
            new CalculatorTool(), new UnitConversionTool(), new WebResearchTool(""));
        String answer = ChatServer.ensureImageToolForExplicitRequest(
            "can u generate me a pic of dinasor", "Sign in to create images and PDFs.", tools);
        assertTrue(tools.imageToolCalled());
        assertTrue(answer.contains("Image Studio is temporarily unavailable"));
        assertFalse(answer.contains("Sign in"));
    }

    @Test
    void imageEndpointReturnsStoredBytesOnlyToAnAuthenticatedOwner() throws Exception {
        byte[] expected = new byte[] {0, 3, 9, 27, 64, (byte) 0xFE};
        String imageId = "11111111-1111-4111-8111-111111111111";
        MongoDatabaseService database = MongoDatabaseService.disabled();
        AuthService auth = new AuthService(database, "");
        ChatServer server = new ChatServer(null, null, Path.of("."), "", database, auth,
            new ChatServer.ImageRepository() {
                @Override public boolean isReady() { return true; }
                @Override public AuthService.User authenticate(String rawToken) {
                    return "valid-test-session".equals(rawToken)
                        ? new AuthService.User("owner-a", "owner@example.test", "Owner", "", true) : null;
                }
                @Override public Document find(String ownerId, String requestedId) {
                    return "owner-a".equals(ownerId) && imageId.equals(requestedId)
                        ? new Document("_id", imageId).append("contentType", "image/png")
                            .append("data", new Binary(expected))
                        : null;
                }
            });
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

    @Test
    void pdfDownloadReturnsExactBytesOnlyToTheAuthenticatedOwner() throws Exception {
        byte[] expected = "%PDF-1.7\nsmall test document".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        String pdfId = "22222222-2222-4222-8222-222222222222";
        MongoDatabaseService database = MongoDatabaseService.disabled();
        AuthService auth = new AuthService(database, "");
        ChatServer server = new ChatServer(null, null, Path.of("."), "", database, auth,
            new ChatServer.ImageRepository() {
                @Override public boolean isReady() { return true; }
                @Override public AuthService.User authenticate(String rawToken) {
                    if ("valid-test-session".equals(rawToken))
                        return new AuthService.User("owner-a", "owner@example.test", "Owner", "", true);
                    if ("other-test-session".equals(rawToken))
                        return new AuthService.User("owner-b", "other@example.test", "Other", "", true);
                    return null;
                }
                @Override public Document find(String ownerId, String requestedId) { return null; }
                @Override public Document findPdf(String ownerId, String requestedId) {
                    return "owner-a".equals(ownerId) && pdfId.equals(requestedId)
                        ? new Document("_id", pdfId).append("fileName", "study report.pdf").append("data", new Binary(expected))
                        : null;
                }
            });
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI uri = URI.create("http://127.0.0.1:" + server.boundPort() + "/api/files/" + pdfId);
            HttpRequest ownerRequest = HttpRequest.newBuilder(uri).header("Cookie", "primesupa_session=valid-test-session").GET().build();
            HttpResponse<byte[]> owner = client.send(ownerRequest, HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(200, owner.statusCode());
            assertEquals("application/pdf", owner.headers().firstValue("Content-Type").orElse(""));
            assertEquals("attachment; filename=\"study report.pdf\"", owner.headers().firstValue("Content-Disposition").orElse(""));
            assertEquals("nosniff", owner.headers().firstValue("X-Content-Type-Options").orElse(""));
            assertEquals("private, no-store", owner.headers().firstValue("Cache-Control").orElse(""));
            assertArrayEquals(expected, owner.body());
            HttpRequest otherRequest = HttpRequest.newBuilder(uri).header("Cookie", "primesupa_session=other-test-session").GET().build();
            assertEquals(404, client.send(otherRequest, HttpResponse.BodyHandlers.ofByteArray()).statusCode());
            HttpRequest anonymousRequest = HttpRequest.newBuilder(uri).GET().build();
            assertEquals(404, client.send(anonymousRequest, HttpResponse.BodyHandlers.ofByteArray()).statusCode());
        } finally { server.stop(); database.close(); }
    }

}
