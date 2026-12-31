package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class GeminiLiveSessionTest {
    @Test
    void createsNonPersistedInteractionAndReturnsOnlyShortLivedClientToken() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        ObjectMapper json = new ObjectMapper();
        List<String> paths = new ArrayList<>();
        List<String> bodies = new ArrayList<>();
        List<String> keys = new ArrayList<>();
        server.createContext("/v1beta/interactions/v1_test123/auth_tokens", exchange -> {
            paths.add(exchange.getRequestURI().getPath());
            bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            keys.add(exchange.getRequestHeaders().getFirst("x-goog-api-key"));
            byte[] response = """
                {"auth_token":"auth_tokens/0123456789abcdef0123456789abcdef","expires_at":"2026-12-23T18:45:00Z"}
                """.strip().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.createContext("/v1beta/interactions", exchange -> {
            paths.add(exchange.getRequestURI().getPath());
            bodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            keys.add(exchange.getRequestHeaders().getFirst("x-goog-api-key"));
            byte[] response = """
                {"id":"v1_test123","status":"in_progress"}
                """.strip().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        try {
            String endpoint = "http://127.0.0.1:" + server.getAddress().getPort() + "/v1beta/models/";
            GeminiClient client = new GeminiClient("server-only-key", "unused-model", HttpClient.newHttpClient(), endpoint);
            GeminiClient.LiveSessionCredentials result = client.createDesktopLiveSession();
            assertEquals("v1_test123", result.interactionId());
            assertEquals("auth_tokens/0123456789abcdef0123456789abcdef", result.authToken());
            assertEquals("2026-12-23T18:45:00Z", result.expiresAt());
            assertEquals(List.of("/v1beta/interactions", "/v1beta/interactions/v1_test123/auth_tokens"), paths);
            assertEquals(List.of("server-only-key", "server-only-key"), keys);
            JsonNode create = json.readTree(bodies.get(0));
            assertEquals("gemini-live-1", create.path("model").asText());
            assertFalse(create.path("store").asBoolean(true));
            assertFalse(create.has("input"));
            assertTrue(create.path("system_instruction").asText().contains("You are Primesupa"));
            assertEquals("draw_guide_annotations", create.path("tools").get(0).path("name").asText());
            assertEquals("clear_guide_annotations", create.path("tools").get(1).path("name").asText());
            assertEquals("ARRAY", create.path("tools").get(0).path("parameters").path("properties").path("annotations").path("type").asText());
            assertEquals("{}", bodies.get(1));

            GeminiClient.LiveSessionCredentials controlResult = client.createDesktopLiveSession("control");
            assertEquals("v1_test123", controlResult.interactionId());
            JsonNode control = json.readTree(bodies.get(2));
            assertTrue(control.path("system_instruction").asText().contains("CONTROL MODE"));
            assertTrue(control.path("system_instruction").asText().contains("Never enter passwords"));
            assertTrue(control.path("system_instruction").asText().contains("result is unverified"));
            assertTrue(control.path("system_instruction").asText().contains("open_website"));
            assertEquals("inspect_controls", control.path("tools").get(2).path("name").asText());
            assertEquals("invoke_control", control.path("tools").get(3).path("name").asText());
            assertEquals("set_text", control.path("tools").get(4).path("name").asText());
            assertEquals("scroll_control", control.path("tools").get(5).path("name").asText());
            assertEquals("open_application", control.path("tools").get(6).path("name").asText());
            assertEquals("STRING", control.path("tools").get(6).path("parameters").path("properties").path("appName").path("type").asText());
            assertFalse(control.path("tools").get(6).path("parameters").path("properties").path("appName").has("enum"));
            assertEquals("open_website", control.path("tools").get(16).path("name").asText());
            assertEquals("list_windows", control.path("tools").get(17).path("name").asText());
            String[] inputTools = {"mouse_click", "mouse_drag", "mouse_scroll", "type_text", "press_keys", "close_application", "draw_shape", "hold_key", "desktop_files", "focus_window", "play_sequence", "run_actions"};
            for (int i = 0; i < inputTools.length; i++) assertEquals(inputTools[i], control.path("tools").get(18 + i).path("name").asText());
            assertEquals("set_music_playing", control.path("tools").get(30).path("name").asText());
            assertEquals("BOOLEAN", control.path("tools").get(30).path("parameters").path("properties").path("playing").path("type").asText());
            assertEquals("look_up", control.path("tools").get(31).path("name").asText());
            assertEquals("STRING", control.path("tools").get(31).path("parameters").path("properties").path("query").path("type").asText());
            assertEquals("draw_art", control.path("tools").get(32).path("name").asText());
            assertEquals("ARRAY", control.path("tools").get(32).path("parameters").path("properties").path("paths").path("type").asText());
            assertEquals("draw_template", control.path("tools").get(33).path("name").asText());
            assertTrue(control.path("tools").get(33).path("parameters").path("properties").path("name").path("enum").toString().contains("bearded_rat"));
            assertEquals("app_help", control.path("tools").get(34).path("name").asText());
            assertEquals("look_now", control.path("tools").get(35).path("name").asText());
            assertEquals("task_status", control.path("tools").get(36).path("name").asText());
            assertTrue(control.path("tools").get(36).path("parameters").path("properties").path("state").path("enum").toString().contains("blocked"));
            assertEquals("wait_for_change", control.path("tools").get(37).path("name").asText());
            assertTrue(control.path("tools").get(37).path("parameters").path("properties").has("reason"));
            assertEquals("check_ready", control.path("tools").get(38).path("name").asText());
            assertEquals("notify_user", control.path("tools").get(39).path("name").asText());
            assertTrue(control.path("tools").get(39).path("parameters").path("properties").path("kind").path("enum").toString().contains("question"));
            assertTrue(control.path("tools").get(39).path("parameters").path("properties").path("kind").path("enum").toString().contains("answer"));
            assertFalse(control.path("tools").get(39).path("parameters").path("properties").path("kind").path("enum").toString().contains("completion"));
            assertTrue(control.path("tools").get(36).path("parameters").path("properties").has("plan"));
            assertTrue(control.path("tools").get(36).path("parameters").path("properties").has("completed"));
            assertTrue(control.path("tools").get(27).path("parameters").path("properties").has("state"));
            assertTrue(control.path("tools").get(21).path("parameters").path("properties").has("submit"));
            assertTrue(control.path("tools").get(18).path("parameters").path("properties").has("real_pointer"));
            assertTrue(control.path("tools").get(20).path("parameters").path("properties").has("real_pointer"));
            assertEquals("ARRAY", control.path("tools").get(29).path("parameters").path("properties").path("actions").path("type").asText());
            assertEquals("ARRAY", control.path("tools").get(28).path("parameters").path("properties").path("steps").path("type").asText());
            String controlPrompt = control.path("system_instruction").asText();
            for (String phrase : new String[] {"PLAN BEFORE YOU ACT", "KEYBOARD FIRST", "ctrl+a", "f fullscreen", "m mute or unmute", "play_sequence", "KEEP THE USER'S MOUSE FREE", "BE QUICK", "run_actions", "real_pointer", "ACT FIRST, TALK LESS", "TEACHING MODE", "RECENT ACTIVITY", "VERIFY BEFORE YOU SAY DONE", "YOU KNOW WINDOWS", "OPENING APPS AND GAMES", "WHICH WINDOW AND WHICH TAB", "TYPING TEXT IN PAINT", "MAXIMIZING AND FULL SCREEN", "set_music_playing", "NEW OR UNFAMILIAR APPS", "AGENT MINDSET", "REPLACE, DELETE, MOVE, FIX", "LAY OUT BEFORE YOU DRAW", "SWITCHING WINDOWS AND TABS", "THE PERSON CAN SWITCH AWAY", "LEARN ANY APP FAST", "SETTINGS, SYSTEM TASKS", "FAST PATHS", "look_up"}) assertTrue(controlPrompt.contains(phrase), phrase);
            assertEquals("ARRAY", control.path("tools").get(19).path("parameters").path("properties").path("points").path("type").asText());
            assertEquals("STRING", control.path("tools").get(3).path("parameters").path("properties").path("window").path("type").asText());
            assertEquals("toggle_control", control.path("tools").get(7).path("name").asText());
            assertEquals("select_control", control.path("tools").get(8).path("name").asText());
            assertEquals("expand_control", control.path("tools").get(9).path("name").asText());
            assertEquals("collapse_control", control.path("tools").get(10).path("name").asText());
            assertEquals("press_key", control.path("tools").get(11).path("name").asText());
            assertEquals("workspace_list", control.path("tools").get(12).path("name").asText());
            assertEquals("workspace_read", control.path("tools").get(13).path("name").asText());
            assertEquals("workspace_search", control.path("tools").get(14).path("name").asText());
            assertEquals("workspace_write", control.path("tools").get(15).path("name").asText());
            assertTrue(control.path("tools").get(11).path("parameters").path("properties").path("key").path("enum").isArray());
            assertEquals("NUMBER", control.path("tools").get(0).path("parameters").path("properties").path("annotations").path("items").path("properties").path("x2").path("type").asText());
            assertEquals(0, control.path("tools").get(0).path("parameters").path("properties").path("annotations").path("items").path("properties").path("x").path("minimum").asInt());
            assertEquals(1, control.path("tools").get(0).path("parameters").path("properties").path("annotations").path("items").path("properties").path("x").path("maximum").asInt());
            assertEquals(20, control.path("tools").get(0).path("parameters").path("properties").path("annotations").path("maxItems").asInt());
            assertEquals(160, control.path("tools").get(0).path("parameters").path("properties").path("annotations").path("items").path("properties").path("text").path("maxLength").asInt());
            assertEquals("STRING", control.path("tools").get(4).path("parameters").path("properties").path("text").path("type").asText());
            assertEquals("{}", bodies.get(3));
            assertEquals("low", control.path("generation_config").path("thinking_level").asText());
            assertFalse(control.path("system_instruction").asText().contains("USER PREFERENCES"));

            client.createDesktopLiveSession("control", "thorough", "Keep replies short.\u0007 Call me Sam.");
            JsonNode custom = json.readTree(bodies.get(4));
            assertEquals("high", custom.path("generation_config").path("thinking_level").asText());
            assertTrue(custom.path("system_instruction").asText().contains("USER PREFERENCES"));
            assertTrue(custom.path("system_instruction").asText().contains("Keep replies short. Call me Sam."));
            assertEquals(600, GeminiClient.cleanLiveInstructions("x".repeat(900)).length());
            assertEquals("", GeminiClient.cleanLiveInstructions(null));
        } finally {
            server.stop(0);
        }
    }
}
