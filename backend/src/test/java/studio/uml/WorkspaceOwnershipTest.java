package studio.uml;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.nio.file.Files;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class WorkspaceOwnershipTest {
    @TempDir Path temp;

    @Test
    void ownersReceiveSeparateCanonicalWorkspaceDirectories() throws Exception {
        WorkspaceService sharedRoot = new WorkspaceService(temp);
        String firstOwner = UUID.randomUUID().toString();
        String secondOwner = UUID.randomUUID().toString();

        WorkspaceService first = sharedRoot.forOwner(firstOwner);
        WorkspaceService second = sharedRoot.forOwner(secondOwner);

        assertNotEquals(first.root(), second.root());
        assertTrue(first.root().startsWith(sharedRoot.root()));
        assertTrue(second.root().startsWith(sharedRoot.root()));
        Path firstFile = first.writePlantUml("diagram.puml", "@startuml\nA -> B\n@enduml\n");
        Path secondFile = second.writePlantUml("diagram.puml", "@startuml\nC -> D\n@enduml\n");
        assertNotEquals(firstFile, secondFile);
        assertTrue(Files.exists(firstFile));
        assertTrue(Files.exists(secondFile));
    }

    @Test
    void rejectsNonUuidWorkspaceOwners() throws Exception {
        WorkspaceService sharedRoot = new WorkspaceService(temp);
        assertThrows(SecurityException.class, () -> sharedRoot.forOwner("../other"));
    }
}
