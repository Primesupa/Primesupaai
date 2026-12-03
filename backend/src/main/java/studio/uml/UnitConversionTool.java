package studio.uml;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Small allow-listed unit converter; parses values and never evaluates user code. */
public final class UnitConversionTool {
    private static final Pattern REQUEST = Pattern.compile(
        "(?i)^\\s*(?:convert\\s+)?([-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+))\\s*"
        + "(km|kilometers?|mi|miles?|m|meters?|cm|centimeters?|mm|millimeters?|"
        + "kg|kilograms?|g|grams?|lb|lbs|pounds?|"
        + "c|°c|celsius|f|°f|fahrenheit)\\s+(?:to|in|into)\\s+"
        + "(km|kilometers?|mi|miles?|m|meters?|cm|centimeters?|mm|millimeters?|"
        + "kg|kilograms?|g|grams?|lb|lbs|pounds?|"
        + "c|°c|celsius|f|°f|fahrenheit)\\s*[?!. ]*$"
    );
    private static final MathContext MC = new MathContext(10);

    public Optional<String> convertIfSupported(String request) {
        if (request == null) return Optional.empty();
        Matcher matcher = REQUEST.matcher(request);
        if (!matcher.matches()) return Optional.empty();
        BigDecimal value = new BigDecimal(matcher.group(1));
        String from = normalize(matcher.group(2));
        String to = normalize(matcher.group(3));
        if (from.equals(to)) return Optional.of(format(value) + " " + to);
        BigDecimal converted;
        String category;
        switch (from + ">" + to) {
            case "km>mi" -> { converted = value.multiply(new BigDecimal("0.6213711922"), MC); category = "distance"; }
            case "mi>km" -> { converted = value.multiply(new BigDecimal("1.609344"), MC); category = "distance"; }
            case "m>cm" -> { converted = value.multiply(new BigDecimal("100"), MC); category = "distance"; }
            case "cm>m" -> { converted = value.divide(new BigDecimal("100"), MC); category = "distance"; }
            case "cm>mm" -> { converted = value.multiply(new BigDecimal("10"), MC); category = "distance"; }
            case "mm>cm" -> { converted = value.divide(new BigDecimal("10"), MC); category = "distance"; }
            case "kg>lb" -> { converted = value.multiply(new BigDecimal("2.2046226218"), MC); category = "mass"; }
            case "lb>kg" -> { converted = value.divide(new BigDecimal("2.2046226218"), MC); category = "mass"; }
            case "g>kg" -> { converted = value.divide(new BigDecimal("1000"), MC); category = "mass"; }
            case "kg>g" -> { converted = value.multiply(new BigDecimal("1000"), MC); category = "mass"; }
            case "c>f" -> { converted = value.multiply(new BigDecimal("1.8"), MC).add(new BigDecimal("32")); category = "temperature"; }
            case "f>c" -> { converted = value.subtract(new BigDecimal("32")).multiply(new BigDecimal("5"), MC).divide(new BigDecimal("9"), MC); category = "temperature"; }
            default -> { return Optional.empty(); }
        }
        return Optional.of(format(value) + " " + from + " = " + format(converted) + " " + to
            + (category.equals("temperature") ? "" : " (approximately)"));
    }

    private static String normalize(String unit) {
        String value = unit.toLowerCase(Locale.ROOT).replace("°", "");
        return switch (value) {
            case "kilometer", "kilometers" -> "km";
            case "mile", "miles" -> "mi";
            case "meter", "meters" -> "m";
            case "centimeter", "centimeters" -> "cm";
            case "millimeter", "millimeters" -> "mm";
            case "kilogram", "kilograms" -> "kg";
            case "gram", "grams" -> "g";
            case "lb", "lbs", "pound", "pounds" -> "lb";
            case "celsius" -> "c";
            case "fahrenheit" -> "f";
            default -> value;
        };
    }
    private static String format(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }
}
