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
    private final MongoDatabaseService database;
    private final String ownerId;
    private final String chatId;
    private final String originalUserRequest;
    private final ImageGenerationService imageGeneration;
    private final java.util.List<String> generatedImageIds = new java.util.ArrayList<>();
    private boolean memoryUpdated;
    private String imageError;
    private boolean imageToolCalled;
    private boolean pdfToolCalled;
    private ArrayNode researchSources = JSON.createArrayNode();
    private ObjectNode generatedPdf;
    private ExtraTools extraTools;
    private java.util.Set<String> disabledFunctions = java.util.Set.of();

    public AgentToolRegistry(CalculatorTool calculator, UnitConversionTool unitConverter,
                             WebResearchTool webResearch) {
        this(calculator, unitConverter, webResearch, null, null, null, null);
    }

    public AgentToolRegistry(CalculatorTool calculator, UnitConversionTool unitConverter,
                             WebResearchTool webResearch, MongoDatabaseService database, String ownerId) {
        this(calculator, unitConverter, webResearch, database, ownerId, null, null, null);
    }
    public AgentToolRegistry(CalculatorTool calculator, UnitConversionTool unitConverter,
                             WebResearchTool webResearch, MongoDatabaseService database, String ownerId,
                             String chatId, ImageGenerationService imageGeneration) {
        this(calculator, unitConverter, webResearch, database, ownerId, chatId, imageGeneration, null);
    }
    public AgentToolRegistry(CalculatorTool calculator, UnitConversionTool unitConverter,
                             WebResearchTool webResearch, MongoDatabaseService database, String ownerId,
                             String chatId, ImageGenerationService imageGeneration, String originalUserRequest) {
        this.calculator = calculator; this.unitConverter = unitConverter; this.webResearch = webResearch;
        this.database = database; this.ownerId = ownerId; this.chatId = chatId;
        this.imageGeneration = imageGeneration; this.originalUserRequest = originalUserRequest;
    }
    public java.util.List<String> generatedImageIds() { return java.util.List.copyOf(generatedImageIds); }
    public String imageError() { return imageError; }
    public boolean imageToolCalled() { return imageToolCalled; }
    public boolean pdfToolCalled() { return pdfToolCalled; }
    public boolean memoryUpdated() { return memoryUpdated; }
    /** Skill loading and delegation from the agent runtime. */
    public void attachExtraTools(ExtraTools extra) { this.extraTools = extra; }
    /** Model functions switched off in Plugins; they are neither offered nor executed. */
    public void disableFunctions(java.util.Set<String> names) { this.disabledFunctions = names == null ? java.util.Set.of() : java.util.Set.copyOf(names); }

    public ArrayNode researchSources() { return researchSources.deepCopy(); }
    public ObjectNode generatedPdf() { return generatedPdf == null ? null : generatedPdf.deepCopy(); }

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

        declarations.add(declaration("save_memory",
            "Save a concise, durable fact the user explicitly wants remembered across conversations. "
                + "Do not save secrets, passwords, credentials, payment data, or sensitive authentication information. "
                + "Choose a stable short key for the fact category and a clean factual sentence under 300 characters.",
            "key", "A stable short key such as learning-language or exam-date.",
            "content", "The concise memory to retain, maximum 300 characters."));
        declarations.add(declaration("forget_memory",
            "Remove a saved memory when the user explicitly asks you to forget it. Use the exact memory key or remembered fact.",
            "query", "The exact memory key or fact to remove."));
        if (imageGeneration != null && imageGeneration.isEnabled() && ownerId != null && chatId != null && !chatId.isBlank()) {
            declarations.add(declaration("generate_image",
                "Use this tool whenever the user asks you to create, generate, draw, or show an image or picture, in any language. You can create images when this tool is declared; do not claim otherwise. Rewrite the request as a concise English image prompt, preserving the user's meaning and adding no unrequested details.",
                "prompt", "A faithful English image prompt, maximum 600 characters."));
        }
        declarations.add(declaration("validate_uml",
            "Run conservative static checks on PlantUML source before saving or rendering it. Checks wrapper markers, forbidden imports, duplicate aliases and use-case include/extend endpoints. This is not a full PlantUML parser or proof of semantic correctness.",
            "plantuml", "Complete PlantUML source, maximum 50000 characters."));


        if (database != null && ownerId != null && !ownerId.isBlank() && chatId != null && !chatId.isBlank()) {
            ObjectNode pdf = JSON.createObjectNode().put("name", "generate_pdf")
                .put("description", "Create a polished PDF only when the user clearly asks for a PDF or document file. The default theme is neutral. Choose a colour theme only when the user names a colour, brand, or style, then map it to the closest preset or a validated six-digit hex accent. Never choose a bright colour without being asked. Supported themes: neutral, ink, navy, emerald, crimson, purple, teal, orange, mono, or {accent: #RRGGBB}. Keep body text and headings dark and readable. Never invent personal facts, invoice amounts, dates, sources, or credentials. Use only supplied CV and invoice details, calculate invoice totals only from supplied line items, and mark missing fields with placeholders. Keep stories as prose without invented headings or contents pages. Never create forged or deceptive official documents. Return the PDF metadata and say \u0027Your PDF is ready\u0027, never that it is from a workspace.");
            ObjectNode schema = pdf.putObject("parameters").put("type", "OBJECT");
            ObjectNode props = schema.putObject("properties");
            props.putObject("title").put("type", "STRING");
            props.putObject("subtitle").put("type", "STRING");
            props.putObject("author").put("type", "STRING");
            props.putObject("date").put("type", "STRING");
            props.putObject("template").put("type", "STRING").putArray("enum").add("document").add("report").add("cv").add("invoice").add("letter");
            props.putObject("language").put("type", "STRING").putArray("enum").add("en").add("fr").add("es").add("ar");
            props.putObject("direction").put("type", "STRING").putArray("enum").add("ltr").add("rtl");
            props.putObject("pageSize").put("type", "STRING").putArray("enum").add("A4").add("LETTER");
            props.putObject("contact").put("type", "STRING");
            props.putObject("from").put("type", "STRING");
            props.putObject("billTo").put("type", "STRING");
            props.putObject("paymentTerms").put("type", "STRING");
            props.putObject("sender").put("type", "STRING");
            props.putObject("recipient").put("type", "STRING");
            props.putObject("subject").put("type", "STRING");
            props.putObject("closing").put("type", "STRING");
            props.putObject("signature").put("type", "STRING");
            props.putObject("skills").put("type", "ARRAY").putObject("items").put("type", "STRING");
            ObjectNode invoiceItems = props.putObject("items").put("type", "ARRAY").putObject("items").put("type", "OBJECT");
            ObjectNode invoiceItemProps = invoiceItems.putObject("properties");
            invoiceItemProps.putObject("description").put("type", "STRING");
            invoiceItemProps.putObject("quantity").put("type", "NUMBER");
            invoiceItemProps.putObject("unitPrice").put("type", "NUMBER");
            invoiceItemProps.putObject("amount").put("type", "NUMBER");
            ObjectNode theme = props.putObject("theme");
            theme.put("description", "Optional PDF palette. Defaults to neutral. Choose a named preset only when the user asks for a colour, brand or style; alternatively pass an object with one six-digit hex accent.");
            ArrayNode themeChoices = theme.putArray("anyOf");
            ObjectNode preset = themeChoices.addObject().put("type", "STRING");
            preset.putArray("enum").add("neutral").add("ink").add("navy").add("emerald").add("crimson").add("purple").add("teal").add("orange").add("mono");
            ObjectNode custom = themeChoices.addObject().put("type", "OBJECT");
            custom.putObject("properties").putObject("accent").put("type", "STRING").put("pattern", "^#[0-9A-Fa-f]{6}$");
            custom.putArray("required").add("accent");
            ObjectNode blocks = props.putObject("blocks").put("type", "ARRAY").putObject("items").put("type", "OBJECT");
            ObjectNode bp = blocks.putObject("properties");
            bp.putObject("type").put("type", "STRING").putArray("enum").add("heading").add("paragraph").add("bullet_list").add("numbered_list").add("table").add("code").add("quote").add("divider").add("page_break");
            bp.putObject("level").put("type", "INTEGER");
            bp.putObject("text").put("type", "STRING");
            bp.putObject("items").put("type", "ARRAY").putObject("items").put("type", "STRING");
            bp.putObject("header").put("type", "ARRAY").putObject("items").put("type", "STRING");
            bp.putObject("rows").put("type", "ARRAY").putObject("items").put("type", "ARRAY").putObject("items").put("type", "STRING");
            schema.putArray("required").add("title").add("blocks");
            declarations.add(pdf);
        }
        if (extraTools != null) for (JsonNode extra : extraTools.declarations()) declarations.add(extra);
        if (!disabledFunctions.isEmpty()) {
            for (int index = declarations.size() - 1; index >= 0; index--)
                if (disabledFunctions.contains(declarations.get(index).path("name").asText(""))) declarations.remove(index);
        }
        return tools;
    }

    public ObjectNode execute(String name, JsonNode arguments) {
        ObjectNode result = JSON.createObjectNode();
        try {
            JsonNode args = arguments == null || !arguments.isObject()
                ? JSON.createObjectNode() : arguments;
            if (name != null && disabledFunctions.contains(name)) {
                result.put("error", "This tool is turned off in Plugins.");
                return result;
            }
            if (extraTools != null && extraTools.handles(name)) return extraTools.execute(name, args);
            switch (name == null ? "" : name) {
                case "search_web" -> {
                    String query = requiredText(args, "query", 500);
                    ObjectNode research = webResearch.researchStructured(query);
                    result.put("context", research.path("context").asText(""));
                    researchSources = research.path("sources").isArray()
                        ? (ArrayNode) research.path("sources").deepCopy() : JSON.createArrayNode();
                    result.set("sources", researchSources.deepCopy());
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
                case "save_memory" -> {
                    requireMemoryOwner();
                    String key = requiredText(args, "key", 80).toLowerCase(Locale.ROOT);
                    String content = requiredText(args, "content", 300);
                    if (containsSecret(key + " " + content)) throw new IllegalArgumentException("I can't save passwords, credentials, payment details, or other secrets.");
                    database.saveMemory(ownerId, key, content);
                    memoryUpdated = true;
                    result.put("saved", true).put("content", content);
                }
                case "forget_memory" -> {
                    requireMemoryOwner();
                    String query = requiredText(args, "query", 300);
                    boolean deleted = database.deleteMemoryMatching(ownerId, query);
                    memoryUpdated |= deleted;
                    result.put("deleted", deleted);
                }
                case "generate_image" -> {
                    imageToolCalled = true;
                    if (imageGeneration == null || !imageGeneration.isEnabled())
                        throw new IllegalStateException("Image Studio is temporarily unavailable. Please try again later.");
                    if (ownerId == null || ownerId.isBlank() || chatId == null || chatId.isBlank())
                        throw new IllegalArgumentException("Sign in and open a saved chat to create images.");
                    String prompt = requiredText(args, "prompt", ImageGenerationService.MAX_PROMPT);
                    ImageGenerationService.ObjectNodeResult generated = imageGeneration.generate(ownerId, chatId, prompt, originalUserRequest);
                    generatedImageIds.add(generated.id());
                    imageError = null;
                    result.put("imageId", generated.id()).put("prompt", generated.prompt()).put("contentType", generated.contentType());
                }

                case "generate_pdf" -> {
                    pdfToolCalled = true;
                    if (database == null || ownerId == null || chatId == null || chatId.isBlank())
                        throw new IllegalArgumentException("PDF creation is available only in a signed-in saved chat.");
                    String request = originalUserRequest == null ? "" : originalUserRequest;
                    if (PdfDocumentService.unsafe(request) || PdfDocumentService.unsafe(args.toString()))
                        throw new IllegalArgumentException("I can’t create forged or misleading official documents. I can make a clearly labelled sample or an honest template instead.");
                    UsageQuotaService quotas = new UsageQuotaService(database);
                    UsageQuotaService.Reservation reservation = quotas.reserve(UsageQuotaService.Kind.PDF, ownerId, 10, 30, 0);
                    boolean committed = false;
                    try {
                        PdfDocumentService.GeneratedPdf pdf = new PdfDocumentService().generate(args, originalUserRequest);
                        String id = database.storePdf(ownerId, chatId, pdf.bytes(), pdf.title(), pdf.fileName(), pdf.pages());
                        quotas.commit(reservation);
                        committed = true;
                        generatedPdf = JSON.createObjectNode().put("id", id).put("title", pdf.title())
                            .put("fileName", pdf.fileName()).put("pages", pdf.pages()).put("size", pdf.bytes().length);
                        generatedPdf.put("message", pdf.pages() > 1 && request.matches("(?is).*\\b(one[ -]page|one page story)\\b.*")
                            ? "Your PDF is ready, but it spans " + pdf.pages() + " pages rather than the requested one page."
                            : "Your PDF is ready.");
                        result.set("pdf", generatedPdf.deepCopy());
                    } finally {
                        if (!committed) quotas.release(reservation);
                    }
                }
                case "validate_uml" -> {
                    String source = requiredText(args, "plantuml", 50_000);
                    UmlSourceValidator.Result validation = new UmlSourceValidator().validate(source);
                    result.put("valid", validation.valid());
                    result.put("validationLevel", "static structural checks only; not a full PlantUML parser or semantic proof");
                    var errors = result.putArray("errors");
                    validation.errors().forEach(errors::add);
                    var warnings = result.putArray("warnings");
                    validation.warnings().forEach(warnings::add);
                }
                default -> result.put("error", "This tool is not available. Choose only a declared tool.");
            }
        } catch (Exception error) {
            String message = error.getMessage();
            if ("generate_image".equals(name)) imageError = message == null || message.isBlank()
                ? "Image creation failed. Please retry." : message;
            if ("generate_pdf".equals(name)) {
                if (message != null && message.contains("PDF_SAFETY_BLOCK")) {
                    message = "I can’t create that document. I can make a clearly labelled sample or a neutral template using fictional details instead.";
                } else if (message != null && message.contains("PDF_FONTS_UNAVAILABLE")) {
                    System.err.println("PDF creation unavailable: required bundled fonts could not be loaded.");
                    message = "PDF creation is unavailable because its required bundled fonts could not be loaded. Please try again later.";
                } else if (message != null && message.contains("PDF_QUOTA_LIMIT")) {
                    message = "PDF limit reached: up to 10 successful PDFs per hour and 30 per day.";
                } else if (message != null && message.contains("PDF_BUSY")) {
                    message = "A PDF is already being created. Please retry in a moment.";
                } else if (message != null && message.contains("PDF_TIMEOUT")) {
                    message = "PDF creation timed out after 60 seconds. Please retry.";
                }
            }
            result.put("error", message == null || message.isBlank()
                ? "The tool could not complete this request." : message);
        }
        return result;
    }

    private void requireMemoryOwner() {
        if (database == null || ownerId == null || ownerId.isBlank())
            throw new IllegalArgumentException("Memory is available only for signed-in accounts.");
    }

    private static boolean containsSecret(String value) {
        return java.util.regex.Pattern.compile("(?i)\\b(password|passcode|credential|api[ _-]?key|secret(?:[ _-]?key)?|token|private[ _-]?key|cvv|cvc|card(?: number| details)?|pin|passphrase|login details|authentication code)\\b")
            .matcher(value).find()
            || java.util.regex.Pattern.compile("(?i)\\b(?:sk-[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16})\\b")
                .matcher(value).find()
            || value.matches(".*\\b(?:\\d[ -]*?){13,19}\\b.*");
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

    private static ObjectNode declaration(String name, String description,
                                          String firstName, String firstDescription,
                                          String secondName, String secondDescription) {
        ObjectNode declaration = JSON.createObjectNode().put("name", name).put("description", description);
        ObjectNode parameters = declaration.putObject("parameters").put("type", "OBJECT");
        ObjectNode properties = parameters.putObject("properties");
        properties.putObject(firstName).put("type", "STRING").put("description", firstDescription);
        properties.putObject(secondName).put("type", "STRING").put("description", secondDescription);
        parameters.putArray("required").add(firstName).add(secondName);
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
