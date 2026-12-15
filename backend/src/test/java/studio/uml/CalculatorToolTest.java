package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CalculatorToolTest {
    private final CalculatorTool calculator = new CalculatorTool();

    @Test void calculatesArithmeticSafely() {
        assertEquals("4", calculator.calculateIfArithmetic("what is 1 + 3").orElseThrow());
        assertEquals("14", calculator.calculateIfArithmetic("calculate (2 + 5) * 2").orElseThrow());
        assertEquals("2.5", calculator.calculateIfArithmetic("10 / 4").orElseThrow());
        assertEquals("-2", calculator.calculateIfArithmetic("-5 + 3").orElseThrow());
    }

    @Test void ignoresNonArithmeticText() {
        assertTrue(calculator.calculateIfArithmetic("what is a diagram").isEmpty());
        assertTrue(calculator.calculateIfArithmetic("hello").isEmpty());
        assertTrue(calculator.calculateIfArithmetic("1 / 0").isEmpty());
    }
}
