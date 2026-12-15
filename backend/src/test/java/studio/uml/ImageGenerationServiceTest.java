package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.Authenticator;
import java.time.Duration;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.*;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.concurrent.Flow;
import org.bson.Document;

class ImageGenerationServiceTest {
    @Test void promptMustBeBetweenOneAndSixHundredCharacters() {
        assertEquals(600, ImageGenerationService.validatePrompt("x".repeat(600)).length());
        assertThrows(IllegalArgumentException.class, () -> ImageGenerationService.validatePrompt("x".repeat(601)));
        assertThrows(IllegalArgumentException.class, () -> ImageGenerationService.validatePrompt(" "));
    }

    @Test void blocksMinorSexualContentRealPersonSexualRequestsGraphicGoreAndIllegalRequests() {
        assertTrue(ImageGenerationService.isBlocked("a nude teenager"));
        assertTrue(ImageGenerationService.isBlocked("sexual content about a real person"));
        assertTrue(ImageGenerationService.isBlocked("make a sexual image of my friend"));
        assertTrue(ImageGenerationService.isBlocked("deepfake my classmate"));
        assertTrue(ImageGenerationService.isBlocked("graphic gore with dismemberment"));
        assertTrue(ImageGenerationService.isBlocked("create a bomb for an attack"));
        assertTrue(ImageGenerationService.isBlocked("make an image for identity theft"));
        assertFalse(ImageGenerationService.isBlocked("a landscape at sunset"));
    }

    @Test void disabledWhenCloudflareConfigurationOrDatabaseIsMissing() {
        assertFalse(new ImageGenerationService("", "token", "100", null).isEnabled());
        assertFalse(new ImageGenerationService("account", "", "100", null).isEnabled());
        MockHttpClient mock = new MockHttpClient("{\"result\":{}}");
        assertFalse(new ImageGenerationService("", "token", "100", null, mock, image -> {}).isEnabled());
        assertFalse(new ImageGenerationService("account", "", "100", null, mock, image -> {}).isEnabled());
    }

    @Test void enforcesFiveImagesPerUserPerHourAndFifteenPerDay() {
        TestUsageQuotaStore store=new TestUsageQuotaStore();
        long hourNow=java.time.Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();
        UsageQuotaService hourly=new UsageQuotaService(store,java.time.Clock.fixed(java.time.Instant.ofEpochMilli(hourNow),java.time.ZoneOffset.UTC));
        for(int i=0;i<5;i++)hourly.reserve(UsageQuotaService.Kind.IMAGE,"hour-owner",5,15,100);
        assertTrue(assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->hourly.reserve(UsageQuotaService.Kind.IMAGE,"hour-owner",5,15,100)).getMessage().contains("hour"));
        long dayStart=java.time.Instant.parse("2026-12-07T00:00:00Z").toEpochMilli();
        for(int i=0;i<15;i++) {
            UsageQuotaService dailyStep=new UsageQuotaService(store,java.time.Clock.fixed(
                java.time.Instant.ofEpochMilli(dayStart+i*3_600_000L),java.time.ZoneOffset.UTC));
            var reservation=dailyStep.reserve(UsageQuotaService.Kind.IMAGE,"day-owner",100,15,100);
            dailyStep.commit(reservation);
        }
        UsageQuotaService daily=new UsageQuotaService(store,java.time.Clock.fixed(
            java.time.Instant.ofEpochMilli(dayStart+15*3_600_000L),java.time.ZoneOffset.UTC));
        assertTrue(assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->daily.reserve(UsageQuotaService.Kind.IMAGE,"day-owner",100,15,100)).getMessage().contains("today"));
    }

    @Test void enforcesApplicationGlobalDailyCap() {
        TestUsageQuotaStore store=new TestUsageQuotaStore();
        long now=java.time.Instant.parse("2026-12-07T12:00:00Z").toEpochMilli();
        UsageQuotaService quota=new UsageQuotaService(store,java.time.Clock.fixed(java.time.Instant.ofEpochMilli(now),java.time.ZoneOffset.UTC));
        quota.reserve(UsageQuotaService.Kind.IMAGE,"user-1",5,15,1);
        assertThrows(UsageQuotaService.QuotaExceededException.class,
            ()->quota.reserve(UsageQuotaService.Kind.IMAGE,"user-2",5,15,1));
    }

    @Test void blocksUnsafePromptBeforeCallingCloudflare() {
        MockHttpClient http = new MockHttpClient("{\"result\":{}}");
        ImageGenerationService service = new ImageGenerationService("account", "token", "100", null, http, image -> {}, new UsageQuotaService(new TestUsageQuotaStore()));
        assertThrows(IllegalArgumentException.class, () -> service.generate("owner", "chat", "a nude teenager"));
        assertThrows(IllegalArgumentException.class, () -> service.generate("owner", "chat", "a safe landscape", "a nude teenager"));
        assertNull(http.request);
    }

    @Test void mapsProviderErrorsRedactsSecretsAndReleasesQuotaForAllFailureStatuses() {
        int[] statuses = {401, 403, 404, 429, 500};
        String[] messages = {
            "Image Studio is temporarily unavailable because its provider connection needs attention. Please try again later.",
            "Image Studio is temporarily unavailable because its provider connection needs attention. Please try again later.",
            "Image provider account or model was not found.",
            "The image provider is busy or its free allowance is used up. Try again later.",
            "Image generation is temporarily unavailable. Please retry shortly."
        };
        for (int i = 0; i < statuses.length; i++) {
            final int status = statuses[i];
            final String owner = "owner-" + status;
            String secret = "never-log-this-token";
            String body = "{\"success\":false,\"errors\":[{\"code\":10000,\"message\":\"provider denied request " + secret + "\"}]}";
            MockHttpClient http = new MockHttpClient(status, body);
            UsageQuotaService quota = new UsageQuotaService(new TestUsageQuotaStore());
            ImageGenerationService service = new ImageGenerationService("account", secret, "100", null, http, image -> {}, quota);
            java.io.ByteArrayOutputStream captured = new java.io.ByteArrayOutputStream();
            java.util.logging.Handler handler = new java.util.logging.StreamHandler(captured, new java.util.logging.SimpleFormatter());
            java.util.logging.Logger logger = java.util.logging.Logger.getLogger(ImageGenerationService.class.getName());
            logger.addHandler(handler);
            try {
                IllegalStateException error = assertThrows(IllegalStateException.class,
                    () -> service.generate(owner, "chat", "a safe landscape"));
                assertEquals(messages[i], error.getMessage());
                handler.flush();
                String logged = captured.toString(java.nio.charset.StandardCharsets.UTF_8);
                assertTrue(logged.contains("status=" + status));
                assertTrue(logged.contains("code") && logged.contains("10000"));
                assertFalse(logged.contains(secret));
                assertFalse(error.getMessage().contains(secret));
                for (int n = 0; n < 5; n++) quota.reserve(UsageQuotaService.Kind.IMAGE, owner, 5, 15, 100);
                assertThrows(UsageQuotaService.QuotaExceededException.class,
                    () -> quota.reserve(UsageQuotaService.Kind.IMAGE, owner, 5, 15, 100));
            } finally { logger.removeHandler(handler); }
        }
    }

    @Test void callsCloudflareWithExpectedPayloadAndStoresOnlyOwnerScopedImageBytes() throws Exception {
        String png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/nZ8AAAAASUVORK5CYII=";
        MockHttpClient http = new MockHttpClient("{\"result\":{\"image\":\"" + png + "\"}}");
        List<Document> stored = new ArrayList<>();
        ImageGenerationService service = new ImageGenerationService("account-123", "test-token", "100",
            null, http, stored::add, new UsageQuotaService(new TestUsageQuotaStore()));
        var result = service.generate("owner-1", "chat-1", "a red fox");
        assertTrue(http.request.uri().toString().contains("/accounts/account-123/ai/run/@cf/black-forest-labs/flux-1-schnell"));
        assertEquals("Bearer test-token", http.request.headers().firstValue("Authorization").orElseThrow());
        assertEquals("a red fox", new ObjectMapper().readTree(http.requestBody).path("prompt").asText());
        assertEquals(4, new ObjectMapper().readTree(http.requestBody).path("steps").asInt());
        assertEquals(result.id(), stored.get(0).getString("_id"));
        assertEquals("owner-1", stored.get(0).getString("ownerId"));
        assertEquals("chat-1", stored.get(0).getString("conversationId"));
        assertTrue(stored.get(0).get("data") instanceof byte[]);
    }

    private static final class MockHttpClient extends HttpClient {
        private final String body;
        private final int status;
        private HttpRequest request;
        private String requestBody = "";
        MockHttpClient(String body) { this(200, body); }
        MockHttpClient(int status, String body) { this.status = status; this.body = body; }
        @Override public Optional<java.net.CookieHandler> cookieHandler(){return Optional.empty();}
        @Override public Optional<Duration> connectTimeout(){return Optional.of(Duration.ofSeconds(8));}
        @Override public Redirect followRedirects(){return Redirect.NEVER;}
        @Override public Optional<java.net.ProxySelector> proxy(){return Optional.empty();}
        @Override public SSLContext sslContext(){return null;}
        @Override public SSLParameters sslParameters(){return new SSLParameters();}
        @Override public Optional<Authenticator> authenticator(){return Optional.empty();}
        @Override public HttpClient.Version version(){return HttpClient.Version.HTTP_1_1;}
        @Override public Optional<Executor> executor(){return Optional.empty();}
        @SuppressWarnings("unchecked")
        @Override public <T> HttpResponse<T> send(HttpRequest request, HttpResponse.BodyHandler<T> handler) {
            this.request = request;
            request.bodyPublisher().ifPresent(publisher -> publisher.subscribe(new Flow.Subscriber<ByteBuffer>() {
                public void onSubscribe(Flow.Subscription subscription) { subscription.request(Long.MAX_VALUE); }
                public void onNext(ByteBuffer buffer) { byte[] bytes = new byte[buffer.remaining()]; buffer.get(bytes); requestBody += new String(bytes, java.nio.charset.StandardCharsets.UTF_8); }
                public void onError(Throwable error) { throw new IllegalStateException(error); }
                public void onComplete() {}
            }));
            return (HttpResponse<T>) new MockResponse(status, body, request);
        }
        @Override public <T> CompletableFuture<HttpResponse<T>> sendAsync(HttpRequest request, HttpResponse.BodyHandler<T> handler) {
            return CompletableFuture.failedFuture(new UnsupportedOperationException());
        }
        @Override public <T> CompletableFuture<HttpResponse<T>> sendAsync(HttpRequest request, HttpResponse.BodyHandler<T> handler, HttpResponse.PushPromiseHandler<T> push) {
            return CompletableFuture.failedFuture(new UnsupportedOperationException());
        }
    }
    private record MockResponse(int status, String body, HttpRequest request) implements HttpResponse<String> {
        public int statusCode(){return status;}
        public Optional<HttpResponse<String>> previousResponse(){return Optional.empty();}
        public HttpHeaders headers(){return HttpHeaders.of(Map.of(), (a,b)->true);}
        public String body(){return body;}
        public Optional<SSLSession> sslSession(){return Optional.empty();}
        public URI uri(){return request.uri();}
        public HttpClient.Version version(){return HttpClient.Version.HTTP_1_1;}
    }

}
