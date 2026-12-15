package studio.uml;

import java.math.BigDecimal;
import java.math.MathContext;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Small, deterministic arithmetic tool. It never evaluates Java, scripts or shell commands. */
public final class CalculatorTool {
    private static final Pattern REQUEST = Pattern.compile(
        "(?i)^\\s*(?:(?:what is|calculate|compute|solve)\\s+)?"
        + "([0-9.()\\s+*/%\\-]+)\\s*[?=]?\\s*$"
    );
    private static final MathContext MC = new MathContext(16);

    public Optional<String> calculateIfArithmetic(String request) {
        if (request == null) return Optional.empty();
        Matcher matcher = REQUEST.matcher(request);
        if (!matcher.matches()) return Optional.empty();
        String expression = matcher.group(1).strip();
        if (expression.isEmpty() || !expression.matches(".*[+*/%\\-].*")) return Optional.empty();
        try {
            BigDecimal result = new Parser(expression).parse();
            return Optional.of(result.stripTrailingZeros().toPlainString());
        } catch (RuntimeException ex) {
            return Optional.empty();
        }
    }

    private static final class Parser {
        private final String s;
        private int p;
        Parser(String s) { this.s = s; }

        BigDecimal parse() {
            BigDecimal value = expression();
            spaces();
            if (p != s.length()) throw new IllegalArgumentException("Unexpected input");
            return value;
        }
        private BigDecimal expression() {
            BigDecimal value = term();
            while (true) {
                spaces();
                if (take('+')) value = value.add(term(), MC);
                else if (take('-')) value = value.subtract(term(), MC);
                else return value;
            }
        }
        private BigDecimal term() {
            BigDecimal value = factor();
            while (true) {
                spaces();
                if (take('*')) value = value.multiply(factor(), MC);
                else if (take('/')) value = value.divide(factor(), MC);
                else if (take('%')) value = value.remainder(factor(), MC);
                else return value;
            }
        }
        private BigDecimal factor() {
            spaces();
            if (take('+')) return factor();
            if (take('-')) return factor().negate(MC);
            if (take('(')) {
                BigDecimal value = expression();
                spaces();
                if (!take(')')) throw new IllegalArgumentException("Missing )");
                return value;
            }
            int start = p;
            boolean dot = false;
            while (p < s.length()) {
                char ch = s.charAt(p);
                if (Character.isDigit(ch)) p++;
                else if (ch == '.' && !dot) { dot = true; p++; }
                else break;
            }
            if (start == p) throw new IllegalArgumentException("Number expected");
            return new BigDecimal(s.substring(start, p), MC);
        }
        private boolean take(char ch) {
            if (p < s.length() && s.charAt(p) == ch) { p++; return true; }
            return false;
        }
        private void spaces() {
            while (p < s.length() && Character.isWhitespace(s.charAt(p))) p++;
        }
    }
}
