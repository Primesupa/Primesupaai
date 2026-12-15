package studio.uml;

import java.io.IOException;
import java.io.InputStream;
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
    private final HttpClient http;
    private final URI endpointBase;

    public UmlDiagramRenderer() {
        this(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8))
            .followRedirects(HttpClient.Redirect.NEVER).build(),
            URI.create("https://kroki.io/plantuml/"));
    }

    UmlDiagramRenderer(HttpClient http, URI endpointBase) {
        this.http = java.util.Objects.requireNonNull(http);
        this.endpointBase = java.util.Objects.requireNonNull(endpointBase);
    }

    public static String validateSource(String source) {
        if (source == null || source.isBlank()) throw new IllegalArgumentException("Diagram source is empty.");
        String clean = source.strip();
        if (clean.length() > MAX_SOURCE) throw new IllegalArgumentException("Diagram source is too large.");
        UmlSourceValidator.Result validation = new UmlSourceValidator().validate(clean);
        if (!validation.valid()) throw new IllegalArgumentException(String.join(" ", validation.errors()));
        return clean;
    }

    static byte[] readBounded(InputStream input, int maxBytes) throws IOException {
        byte[] body = input.readNBytes(maxBytes + 1);
        if (body.length > maxBytes) throw new IllegalStateException("UML_RENDER_OUTPUT: Rendered diagram is too large.");
        return body;
    }

    public byte[] render(String source, String format) throws Exception {
        String clean = validateSource(source);
        String output = format == null ? "svg" : format.toLowerCase(Locale.ROOT);
        if (!output.equals("svg") && !output.equals("png")) throw new IllegalArgumentException("Choose SVG or PNG format.");
        String contentType = output.equals("svg") ? "image/svg+xml" : "image/png";
        HttpRequest request = HttpRequest.newBuilder(endpointBase.resolve(output))
            .timeout(Duration.ofSeconds(30)).header("Content-Type", "text/plain; charset=utf-8")
            .header("Accept", contentType).POST(HttpRequest.BodyPublishers.ofString(clean, StandardCharsets.UTF_8)).build();
        HttpResponse<InputStream> response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
        byte[] body;
        try (InputStream responseBody = response.body()) {
            body = readBounded(responseBody, MAX_OUTPUT);
        }
        if (response.statusCode() < 200 || response.statusCode() >= 300)
            throw new IllegalStateException("UML_RENDER_PROVIDER: Renderer returned HTTP " + response.statusCode() + ".");
        if (body.length == 0 || body.length > MAX_OUTPUT)
            throw new IllegalStateException("UML_RENDER_OUTPUT: Rendered diagram is empty or too large.");
        String returnedType = response.headers().firstValue("Content-Type").orElse("").toLowerCase(Locale.ROOT);
        if (output.equals("svg")) {
            String prefix = new String(body, 0, Math.min(body.length, 512), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
            if (!returnedType.contains("svg") || !prefix.contains("<svg"))
                throw new IllegalStateException("UML_RENDER_OUTPUT: Renderer did not return valid SVG.");
        } else if (!returnedType.contains("image/png") || body.length < 8
            || (body[0] & 0xff) != 0x89 || body[1] != 0x50 || body[2] != 0x4e || body[3] != 0x47) {
            throw new IllegalStateException("UML_RENDER_OUTPUT: Renderer did not return valid PNG.");
        }
        return body;
    }
}
