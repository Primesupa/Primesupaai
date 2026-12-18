package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class CloudflareShapeSketchClientTest {
    @Test void usesCloudflareJsonModeAndExtractsTheGeometryResponse() throws Exception {
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        AtomicReference<String> requestBody=new AtomicReference<>();
        server.createContext("/accounts/test-account/ai/v1/chat/completions",exchange->{
            requestBody.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            byte[] body="{\"choices\":[{\"message\":{\"content\":\"{\\\"label\\\":\\\"Whale\\\",\\\"primitives\\\":[]}\"}}]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type","application/json");
            exchange.sendResponseHeaders(200,body.length);exchange.getResponseBody().write(body);exchange.close();
        });server.start();
        try{
            var client=new CloudflareShapeSketchClient("test-account","test-token",null,HttpClient.newHttpClient(),"http://127.0.0.1:"+server.getAddress().getPort()+"/accounts/");
            String result=client.generate("generate a whale");
            assertTrue(result.contains("Whale"));
            var body=new ObjectMapper().readTree(requestBody.get());
            assertEquals(CloudflareShapeSketchClient.DEFAULT_MODEL,body.path("model").asText());
            assertEquals("json_object",body.path("response_format").path("type").asText());
            assertTrue(body.path("messages").get(0).path("content").asText().contains("broad tail flukes"));
            assertEquals("generate a whale",body.path("messages").get(1).path("content").asText());
        }finally{server.stop(0);}
    }
    @Test void doesNotCallCloudflareWithoutBothCredentials() {
        var client=new CloudflareShapeSketchClient("","",null,HttpClient.newHttpClient(),"https://invalid/");
        assertFalse(client.isConfigured());assertNull(client.generate("whale"));
    }
    @Test void rejectsBlankOrOversizedPromptsBeforeNetwork() {
        var client=new CloudflareShapeSketchClient("account","token",null,HttpClient.newHttpClient(),"https://invalid/");
        assertNull(client.generate(" "));assertNull(client.generate("x".repeat(501)));
    }
    @Test void returnsNullForProviderErrorsWithoutLoggingPromptOrResponse() throws Exception {
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/",exchange->{byte[] body="private-provider-error-body".getBytes(StandardCharsets.UTF_8);exchange.sendResponseHeaders(429,body.length);exchange.getResponseBody().write(body);exchange.close();});
        server.start();String secretPrompt="private-whale-prompt-91";
        var previous=System.out;var captured=new java.io.ByteArrayOutputStream();
        try(var sink=new java.io.PrintStream(captured,true,StandardCharsets.UTF_8)){
            System.setOut(sink);
            var client=new CloudflareShapeSketchClient("account","token",null,HttpClient.newHttpClient(),"http://127.0.0.1:"+server.getAddress().getPort()+"/");
            assertNull(client.generate(secretPrompt));assertTrue(client.isDegraded());
        }finally{System.setOut(previous);server.stop(0);}
        String logs=captured.toString(StandardCharsets.UTF_8);
        assertEquals("SKETCH_HTTP_429"+System.lineSeparator(),logs);
        assertFalse(logs.contains(secretPrompt));assertFalse(logs.contains("private-provider-error-body"));
    }
}
