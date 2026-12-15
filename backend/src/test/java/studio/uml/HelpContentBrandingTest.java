package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

class HelpContentBrandingTest {
    private static final Pattern INTERNAL_PROVIDER_TERMS = Pattern.compile(
        "(?i)\\b(gemini|google\\s+ai|cloudflare|flux|mongodb|atlas|tavily|kroki|groq|render|api\\s+key|workers\\s+ai|openhtmltopdf|pdfbox)\\b");

    @Test
    void allHelpContentFilesUsePrimesupaBrandingAndDoNotExposeInfrastructureNames() throws Exception {
        Path frontend = Path.of("..", "frontend");
        assertTrue(Files.isDirectory(frontend), "Frontend directory must exist");
        List<Path> contentFiles;
        try (Stream<Path> paths = Files.walk(frontend)) {
            contentFiles = paths.filter(Files::isRegularFile)
                .filter(path -> path.getFileName().toString().matches("help-content.*\\.(js|json|md|html)"))
                .toList();
        }
        assertFalse(contentFiles.isEmpty(), "Add the public help content file before shipping help articles");
        for (Path file : contentFiles) {
            String content = Files.readString(file);
            var matcher = INTERNAL_PROVIDER_TERMS.matcher(content);
            assertFalse(matcher.find(), () -> file + " exposes an internal provider or infrastructure name: " + matcher.group());
        }
    }
}
