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
        if (source.length() > 50_000) throw new IllegalArgumentException("Diagram is too large.");
        UmlSourceValidator.Result validation = new UmlSourceValidator().validate(source);
        if (!validation.valid()) throw new IllegalArgumentException(String.join(" ", validation.errors()));
        return workspace.writePlantUml(fileName, source + System.lineSeparator());
    }
}