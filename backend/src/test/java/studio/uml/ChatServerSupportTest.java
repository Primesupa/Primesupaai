package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class ChatServerSupportTest {
    @Test
    void supportEndpointRejectsMissingCsrfAndCrossOriginRequestsWith403() throws Exception {
        ChatServer server=new ChatServer(null,null,Path.of("."));
        server.start(0);
        try {
            HttpClient client=HttpClient.newHttpClient();
            URI uri=URI.create("http://127.0.0.1:"+server.boundPort()+"/api/support");
            HttpResponse<String> missingCsrf=client.send(request(uri,false,null),HttpResponse.BodyHandlers.ofString());
            assertEquals(403,missingCsrf.statusCode());
            HttpResponse<String> wrongOrigin=client.send(request(uri,true,"https://attacker.invalid"),HttpResponse.BodyHandlers.ofString());
            assertEquals(403,wrongOrigin.statusCode());
        } finally { server.stop(); }
    }

    private static HttpRequest request(URI uri,boolean csrf,String origin) {
        HttpRequest.Builder builder=HttpRequest.newBuilder(uri).header("Content-Type","application/json")
            .header("Origin",origin==null?uri.getScheme()+"://"+uri.getAuthority():origin)
            .header("Cookie","primesupa_csrf=support-csrf")
            .POST(HttpRequest.BodyPublishers.noBody());
        if(csrf)builder.header("X-CSRF-Token","support-csrf");
        return builder.build();
    }
}
