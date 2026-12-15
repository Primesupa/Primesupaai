package studio.uml;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import static org.junit.jupiter.api.Assertions.*;

class AudioTranscriptionTest {
    @TempDir Path tempDir;

    @Test
    void endpointRequiresAuthenticationAndAllowsOnlyTheOwnMicrophone() throws Exception {
        ChatServer server = new ChatServer(new GeminiClient("", "gemini-test"),
            new WorkspaceService(tempDir.resolve("workspace")), Path.of("frontend"));
        server.start(0);
        try {
            HttpClient client = HttpClient.newHttpClient();
            URI base = URI.create("http://127.0.0.1:" + server.boundPort());
            HttpResponse<String> health = client.send(HttpRequest.newBuilder(base.resolve("/api/health")).GET().build(),
                HttpResponse.BodyHandlers.ofString());
            assertEquals("camera=(), microphone=(self), geolocation=()",
                health.headers().firstValue("Permissions-Policy").orElse(""));
            HttpResponse<String> denied = client.send(HttpRequest.newBuilder(base.resolve("/api/transcribe"))
                .header("Content-Type", "audio/webm").POST(HttpRequest.BodyPublishers.ofByteArray(new byte[] {1})).build(),
                HttpResponse.BodyHandlers.ofString());
            assertEquals(401, denied.statusCode());
        } finally {
            server.stop();
        }
    }

    @Test
    void enforcesAudioMimeSizeAndDurationLimits() {
        assertTrue(ChatServer.validTranscriptionAudio(new byte[] {1}, "audio/webm", 60_000));
        assertFalse(ChatServer.validTranscriptionAudio(new byte[] {1}, "audio/webm", 60_001));
        assertFalse(ChatServer.validTranscriptionAudio(new byte[0], "audio/webm", 1));
        assertFalse(ChatServer.validTranscriptionAudio(new byte[ChatServer.MAX_TRANSCRIPTION_BYTES + 1], "audio/webm", 1));
        assertFalse(ChatServer.validTranscriptionAudio(new byte[] {1}, "application/octet-stream", 1));
    }

    @Test
    void limitsEachUserToTwentyTranscriptionsPerMinute() {
        String user = "transcription-test-" + java.util.UUID.randomUUID();
        long now = 1_000_000L;
        TestUsageQuotaStore store=new TestUsageQuotaStore();
        UsageQuotaService quota=new UsageQuotaService(store,java.time.Clock.fixed(
            java.time.Instant.ofEpochMilli(now),java.time.ZoneOffset.UTC));
        for (int i = 0; i < 20; i++) quota.reserve(UsageQuotaService.Kind.TRANSCRIBE,user,20,0,0);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->quota.reserve(UsageQuotaService.Kind.TRANSCRIBE,user,20,0,0));
        UsageQuotaService nextMinute=new UsageQuotaService(store,java.time.Clock.fixed(
            java.time.Instant.ofEpochMilli(now+60_100),java.time.ZoneOffset.UTC));
        assertDoesNotThrow(()->nextMinute.reserve(UsageQuotaService.Kind.TRANSCRIBE,user,20,0,0));
    }
}
