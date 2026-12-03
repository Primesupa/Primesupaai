package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Allow-listed tools exposed to Gemini through native function calling.
 * The model chooses when to call a tool; this registry enforces what can run.
 */
public final class AgentToolRegistry {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final CalculatorTool calculator;
    private final UnitConversionTool unitConverter;
    private final WebResearchTool webResearch;

    public AgentToolRegistry(CalculatorTool calculator, UnitConversionTool unitConverter,
                             WebResearchTool webResearch) {
        this.calculator = calculator;
        this.unitConverter = unitConverter;
        this.webResearch = webResearch;
    }

    public ArrayNode declarations() {
        ArrayNode tools = JSON.createArrayNode();
        ObjectNode tool = tools.addObject();
        ArrayNode declarations = tool.putArray("functionDeclarations");

        declarations.add(declaration("search_web",
            "Search the public web for current, recent, specific, or externally verifiable information. "
                + "Use this for live facts such as exchange rates, weather, prices, news, current software versions, "
                + "and when the user asks for sources. Returns labelled source extracts and URLs.",
            "query", "The focused web search query, including relevant location or date context."));

        declarations.add(declaration("calculate",
            "Evaluate a mathematical expression accurately. Use for arithmetic or calculations where precision matters.",
            "expression", "A plain arithmetic expression using numbers, parentheses, +, -, *, / and %."));

        declarations.add(declaration("convert_units",
            "Convert a physical measurement between supported units. Provide the full request in natural language, "
                + "for example '12 km to miles' or '72 Fahrenheit to Celsius'.",
            "request", "A complete physical unit conversion request."));

        declarations.add(declaration("get_current_time",
            "Get the current local date and time for an IANA time zone, such as Africa/Algiers or Asia/Tokyo.",
            "timezone", "An IANA time-zone identifier for the requested location."));

        return tools;
    }

    public ObjectNode execute(String name, JsonNode arguments) {
        ObjectNode result = JSON.createObjectNode();
        try {
            JsonNode args = arguments == null || !arguments.isObject()
                ? JSON.createObjectNode() : arguments;
            switch (name == null ? "" : name) {
                case "search_web" -> {
                    String query = requiredText(args, "query", 500);
                    result.put("sources", webResearch.research(query));
                }
                case "calculate" -> {
                    String expression = requiredText(args, "expression", 300);
                    String answer = calculator.calculateIfArithmetic(expression)
                        .orElseThrow(() -> new IllegalArgumentException("The expression could not be evaluated safely."));
                    result.put("result", answer);
                }
                case "convert_units" -> {
                    String request = requiredText(args, "request", 300);
                    String answer = unitConverter.convertIfSupported(request)
                        .orElseThrow(() -> new IllegalArgumentException("That unit conversion is not supported by the current converter."));
                    result.put("result", answer);
                }
                case "get_current_time" -> {
                    String timezone = requiredText(args, "timezone", 100);
                    ZonedDateTime now = ZonedDateTime.now(ZoneId.of(timezone));
                    result.put("timezone", now.getZone().getId());
                    result.put("localDateTime", now.format(DateTimeFormatter.ofPattern(
                        "EEEE, d MMMM yyyy 'at' HH:mm:ss z", Locale.ENGLISH)));
                    result.put("iso8601", now.toOffsetDateTime().toString());
                }
                default -> result.put("error", "This tool is not available. Choose only a declared tool.");
            }
        } catch (Exception error) {
            String message = error.getMessage();
            result.put("error", message == null || message.isBlank()
                ? "The tool could not complete this request." : message);
        }
        return result;
    }

    private static ObjectNode declaration(String name, String description,
                                          String argumentName, String argumentDescription) {
        ObjectNode declaration = JSON.createObjectNode()
            .put("name", name)
            .put("description", description);
        ObjectNode parameters = declaration.putObject("parameters").put("type", "OBJECT");
        parameters.putObject("properties").putObject(argumentName)
            .put("type", "STRING").put("description", argumentDescription);
        parameters.putArray("required").add(argumentName);
        return declaration;
    }

    private static String requiredText(JsonNode args, String name, int maxLength) {
        String value = args.path(name).asText("").strip();
        if (value.isBlank() || value.length() > maxLength) {
            throw new IllegalArgumentException("A valid " + name + " is required (maximum " + maxLength + " characters).");
        }
        return value;
    }
}
