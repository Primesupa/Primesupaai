package devharness.uml;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.regex.Pattern;

/** Saves PlantUML sources below one configured workspace directory only. */
public final class PlantUmlWorkspace {
    private static final Pattern SAFE_NAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,79}");
    private final Path root;

    public PlantUmlWorkspace(Path root) throws IOException {
        Files.createDirectories(root);
        this.root = root.toRealPath();
    }

    public Path save(String requestedName, String source) throws IOException {
        if (requestedName == null || !SAFE_NAME.matcher(requestedName).matches()) {
            throw new IllegalArgumentException("Use a simple file name (letters, numbers, dot, dash or underscore).");
        }
        if (source == null || !source.contains("@startuml") || !source.contains("@enduml")) {
            throw new IllegalArgumentException("The content must be a complete PlantUML diagram.");
        }
        String name = requestedName.endsWith(".puml") ? requestedName : requestedName + ".puml";
        Path target = root.resolve(name).normalize();
        if (!target.getParent().equals(root)) {
            throw new IllegalArgumentException("Path outside the UML workspace is not allowed.");
        }
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS) && Files.isSymbolicLink(target)) {
            throw new IllegalArgumentException("Symbolic links are not allowed.");
        }
        Files.writeString(target, source, StandardCharsets.UTF_8);
        return target;
    }

    public Path root() {
        return root;
    }
}
