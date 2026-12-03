package studio.uml;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;

/** All generated artifacts stay inside one canonical workspace directory. */
public final class WorkspaceService {
    private final Path root;
    public WorkspaceService(Path root) throws IOException {
        Files.createDirectories(root);
        this.root = root.toRealPath();
    }
    /** Returns an isolated workspace rooted below this service's canonical root. */
    public WorkspaceService forOwner(String ownerId) throws IOException {
        if (ownerId == null || ownerId.isBlank()) throw new SecurityException("Workspace owner is required.");
        final String canonicalOwner;
        try { canonicalOwner = java.util.UUID.fromString(ownerId).toString(); }
        catch (IllegalArgumentException error) { throw new SecurityException("Workspace owner is invalid."); }
        Path ownerPath = root.resolve(canonicalOwner).normalize();
        if (!ownerPath.startsWith(root)) throw new SecurityException("Workspace path denied.");
        Files.createDirectories(ownerPath);
        Path realOwnerPath = ownerPath.toRealPath();
        if (!realOwnerPath.startsWith(root)) throw new SecurityException("Workspace path denied.");
        return new WorkspaceService(realOwnerPath);
    }

    public Path writePlantUml(String requestedName, String source) throws IOException {
        String name = requestedName == null ? "diagram.puml" : requestedName;
        name = name.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!name.endsWith(".puml")) name += ".puml";
        Path target = root.resolve(name).normalize();
        if (!target.startsWith(root)) throw new SecurityException("Workspace path denied");
        Path parent = target.getParent();
        if (parent != null) Files.createDirectories(parent);
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS) && !target.toRealPath().startsWith(root))
            throw new SecurityException("Symbolic link outside workspace denied");
        Files.writeString(target, source);
        return target;
    }
    public Path root() { return root; }
}