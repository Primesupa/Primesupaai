package studio.uml;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class UnitConversionToolTest {
    private final UnitConversionTool converter = new UnitConversionTool();

    @Test void convertsCommonUnits() {
        assertTrue(converter.convertIfSupported("convert 5 km to miles").orElseThrow().startsWith("5 km = 3.106855961 mi"));
        assertTrue(converter.convertIfSupported("20 celsius to fahrenheit").orElseThrow().contains("68 f"));
        assertTrue(converter.convertIfSupported("2 kg in pounds").orElseThrow().startsWith("2 kg = 4.409245244 lb"));
        assertTrue(converter.convertIfSupported("100 cm to m").orElseThrow().startsWith("100 cm = 1 m"));
    }

    @Test void ignoresUnsupportedConversions() {
        assertTrue(converter.convertIfSupported("convert 5 litres to gallons").isEmpty());
        assertTrue(converter.convertIfSupported("hello").isEmpty());
    }
}
