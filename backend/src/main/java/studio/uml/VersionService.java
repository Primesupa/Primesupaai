package studio.uml;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.regex.Pattern;

/** Loads the product version once when the application starts. */
final class VersionService {
    private static final String DEFAULT_VERSION = "1.0.0";
    private static final Pattern VERSION_PATTERN = Pattern.compile("^\\d+\\.\\d+\\.\\d+$");
    private static final String VERSION = loadVersion();

    private VersionService() {}

    static String version() {
        return VERSION;
    }

    static String identity() {
        return "I'm Primesupa " + VERSION + ".";
    }

    static String readVersion(Path file) {
        try {
            String candidate = Files.readString(file, StandardCharsets.UTF_8).strip();
            return VERSION_PATTERN.matcher(candidate).matches() ? candidate : DEFAULT_VERSION;
        } catch (IOException | SecurityException unavailable) {
            return DEFAULT_VERSION;
        }
    }

    private static String loadVersion() {
        Path rootVersion = Path.of("VERSION");
        if (Files.isRegularFile(rootVersion)) return readVersion(rootVersion);
        return readVersion(Path.of("..", "VERSION"));
    }
}
