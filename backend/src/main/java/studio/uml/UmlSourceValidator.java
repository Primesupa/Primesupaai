package studio.uml;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Conservative PlantUML linter. It is not a full parser or semantic proof. */
public final class UmlSourceValidator {
    private static final int MAX_SOURCE = 50_000;
    private static final Pattern DECLARATION = Pattern.compile(
        "(?im)^\\s*(?:abstract\\s+class|actor|usecase|class|interface|enum|participant|boundary|control|entity|database|collections|queue|component|package|node|cloud|state|object)\\s+(?:\"[^\"]+\"|[\\w.$:-]+)(?:\\s+as\\s+([\\w.$:-]+))?\\b");
    private static final Pattern USE_CASE = Pattern.compile(
        "(?im)^\\s*usecase\\s+(?:\"[^\"]+\"|[\\w.$:-]+)(?:\\s+as\\s+([\\w.$:-]+))?\\b");
    private static final Pattern USE_CASE_RELATION = Pattern.compile(
        "(?im)^\\s*([\\w.$:-]+)\\s+(\\.\\.>|\\.\\.\\|>)\\s+([\\w.$:-]+)\\s*:\\s*<<\\s*(include|extend)\\s*>>");
    private static final Pattern IMPORT = Pattern.compile("(?im)^\\s*!(?:include(?:url)?|import)\\b");

    public record Result(boolean valid, List<String> errors, List<String> warnings) { }

    public Result validate(String source) {
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();
        if (source == null || source.isBlank()) {
            errors.add("Diagram source is empty.");
            return new Result(false, List.copyOf(errors), List.copyOf(warnings));
        }
        String clean = source.strip();
        if (clean.length() > MAX_SOURCE) errors.add("Diagram source exceeds 50000 characters.");
        if (count(clean, "@startuml") != 1 || count(clean, "@enduml") != 1
            || !clean.startsWith("@startuml") || !clean.endsWith("@enduml")) {
            errors.add("A diagram must contain exactly one @startuml marker at the beginning and one @enduml marker at the end.");
        }
        if (IMPORT.matcher(clean).find()) errors.add("PlantUML include and import directives are disabled for safe rendering.");

        Set<String> aliases = new HashSet<>();
        Set<String> useCases = new HashSet<>();
        Matcher declarations = DECLARATION.matcher(clean);
        while (declarations.find()) {
            String alias = declarations.group(1);
            if (alias != null && !aliases.add(alias)) errors.add("Duplicate PlantUML alias: " + alias);
        }
        Matcher cases = USE_CASE.matcher(clean);
        while (cases.find()) {
            String alias = cases.group(1);
            if (alias != null) useCases.add(alias);
        }
        Matcher relations = USE_CASE_RELATION.matcher(clean);
        while (relations.find()) {
            String from = relations.group(1);
            String to = relations.group(3);
            String relation = relations.group(4).toLowerCase(java.util.Locale.ROOT);
            if (!useCases.contains(from) || !useCases.contains(to)) {
                errors.add("The << " + relation + " >> relationship must connect two declared use cases: " + from + " and " + to + ".");
            }
        }
        if ((clean.contains("<<include>>") || clean.contains("<<extend>>"))
            && !USE_CASE_RELATION.matcher(clean).find()) {
            warnings.add("A use-case include/extend label was found, but its dashed relationship could not be checked. Use aliases and a dashed arrow.");
        }
        return new Result(errors.isEmpty(), List.copyOf(errors), List.copyOf(warnings));
    }

    private static int count(String source, String token) {
        int total = 0, from = 0;
        while ((from = source.indexOf(token, from)) >= 0) { total++; from += token.length(); }
        return total;
    }
}
