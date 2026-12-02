package devharness.uml;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Files;
import java.nio.file.Path;
import static org.junit.jupiter.api.Assertions.*;

class PlantUmlWorkspaceTest {
    @TempDir Path temp;
    @Test void savesOnlyValidPlantUmlInsideWorkspace() throws Exception {
        PlantUmlWorkspace workspace = new PlantUmlWorkspace(temp.resolve("uml"));
        Path saved = workspace.save("address-book", "@startuml\nclass Contact\n@enduml");
        assertTrue(saved.startsWith(workspace.root()));
        assertTrue(Files.readString(saved).contains("class Contact"));
        assertEquals("address-book.puml", saved.getFileName().toString());
    }
    @Test void rejectsTraversalAndNonPlantUmlContent() throws Exception {
        PlantUmlWorkspace workspace = new PlantUmlWorkspace(temp.resolve("uml"));
        assertThrows(IllegalArgumentException.class, () -> workspace.save("../outside", "@startuml\n@enduml"));
        assertThrows(IllegalArgumentException.class, () -> workspace.save("broken", "class Contact"));
    }
}
