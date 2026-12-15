package devharness.uml;

import java.io.IOException;
import java.nio.file.Path;

/**
 * Small adapter used by the DevHarness tool registry when wiring the UML agent.
 * The LLM-facing tool schema is intentionally kept framework-neutral.
 */
public final class GenerateUmlTool {
    private final PlantUmlWorkspace workspace;

    public GenerateUmlTool(PlantUmlWorkspace workspace) {
        this.workspace = workspace;
    }

    public String name() {
        return "generate_uml";
    }

    public String description() {
        return "Validate and save a UML diagram as a PlantUML .puml file in the approved workspace.";
    }

    public Path execute(String fileName, String plantUml) throws IOException {
        return workspace.save(fileName, plantUml);
    }
}
