package studio.uml;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;

class VersionServiceTest {
    @TempDir
    Path temporaryDirectory;

    @Test
    void readsAValidSemanticVersion() throws Exception {
        Path versionFile = temporaryDirectory.resolve("VERSION");
        Files.writeString(versionFile, "2.4.7\n");
        assertEquals("2.4.7", VersionService.readVersion(versionFile));
    }

    @Test
    void fallsBackWhenTheVersionIsInvalid() throws Exception {
        Path versionFile = temporaryDirectory.resolve("VERSION");
        Files.writeString(versionFile, "2.4");
        assertEquals("1.0.0", VersionService.readVersion(versionFile));
    }

    @Test
    void fallsBackWhenTheVersionFileIsMissing() {
        assertEquals("1.0.0", VersionService.readVersion(temporaryDirectory.resolve("missing")));
    }
}
