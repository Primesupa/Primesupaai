package studio.uml;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;

/** Renders validated PlantUML through the public Kroki API. Diagram source is sent to that service. */
public final class UmlDiagramRenderer {
    private static final int MAX_SOURCE = 100_000;
    private static final int MAX_OUTPUT = 4_000_000;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8))
        .followRedirects(HttpClient.Redirect.NEVER).build();

    public static String validateSource(String source) {
        if (source == null || source.isBlank()) throw new IllegalArgumentException("Diagram source is empty.");
        String clean = source.strip();
        if (clean.length() > MAX_SOURCE) throw new IllegalArgumentException("Diagram source is too large.");
        if (!clean.startsWith("@startuml") || !clean.endsWith("@enduml"))
            throw new IllegalArgumentException("A diagram must start with @startuml and end with @enduml.");
        if (java.util.regex.Pattern.compile("(?im)^\\s*!(?:include(?:url)?|import)\\b").matcher(clean).find())
            throw new IllegalArgumentException("External and local PlantUML imports are disabled for safe rendering.");
        return clean;
    }

    public byte[] render(String source, String format) throws Exception {
        String clean = validateSource(source);
        String output = format == null ? "svg" : format.toLowerCase(Locale.ROOT);
        if (!output.equals("svg") && !output.equals("png")) throw new IllegalArgumentException("Choose SVG or PNG format.");
        String contentType = output.equals("svg") ? "image/svg+xml" : "image/png";
        HttpRequest request = HttpRequest.newBuilder(URI.create("https://kroki.io/plantuml/" + output))
            .timeout(Duration.ofSeconds(30)).header("Content-Type", "text/plain; charset=utf-8")
            .header("Accept", contentType).POST(HttpRequest.BodyPublishers.ofString(clean, StandardCharsets.UTF_8)).build();
        HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
        byte[] body = response.body();
        if (response.statusCode() < 200 || response.statusCode() >= 300)
            throw new IllegalStateException("UML_RENDER_PROVIDER: Renderer returned HTTP " + response.statusCode() + ".");
        if (body.length == 0 || body.length > MAX_OUTPUT)
            throw new IllegalStateException("UML_RENDER_OUTPUT: Rendered diagram is empty or too large.");
        String returnedType = response.headers().firstValue("Content-Type").orElse("").toLowerCase(Locale.ROOT);
        if (output.equals("svg")) {
            String prefix = new String(body, 0, Math.min(body.length, 512), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
            if (!returnedType.contains("svg") || !prefix.contains("<svg"))
                throw new IllegalStateException("UML_RENDER_OUTPUT: Renderer did not return valid SVG.");
        } else if (body.length < 8 || (body[0] & 0xff) != 0x89 || body[1] != 0x50 || body[2] != 0x4e || body[3] != 0x47) {
            throw new IllegalStateException("UML_RENDER_OUTPUT: Renderer did not return valid PNG.");
        }
        return body;
    }
}
