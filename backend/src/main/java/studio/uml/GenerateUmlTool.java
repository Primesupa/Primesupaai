package studio.uml;

import java.io.IOException;
import java.nio.file.Path;

/** Validates and stores generated PlantUML source inside the workspace. */
public final class GenerateUmlTool {
    private final WorkspaceService workspace;
    public GenerateUmlTool(WorkspaceService workspace) { this.workspace = workspace; }

    public Path execute(String fileName, String plantUml) throws IOException {
        if (plantUml == null || plantUml.isBlank()) throw new IllegalArgumentException("PlantUML source is empty.");
        String source = plantUml.strip();
        if (!source.startsWith("@startuml") || !source.endsWith("@enduml"))
            throw new IllegalArgumentException("A diagram must start with @startuml and end with @enduml.");
        if (source.length() > 100_000) throw new IllegalArgumentException("Diagram is too large.");
        return workspace.writePlantUml(fileName, source + System.lineSeparator());
    }
}