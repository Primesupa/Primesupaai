package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;

class OrbShapeRequestTest {
    @Test void detectsExplicitEnglishOrbShapeRequests() {
        assertTrue(OrbShapeRequest.matches("Generate me a temple with orbs"));
        assertTrue(OrbShapeRequest.matches("Make a 3D house using particle orbs"));
        assertTrue(OrbShapeRequest.matches("Create a whale with the Living Orb"));
    }
    @Test void detectsArabicOrbShapeRequests() {
        assertTrue(OrbShapeRequest.matches("حوّلها إلى شكل باستخدام الأجرام"));
        assertTrue(OrbShapeRequest.matches("أنشئ شكلا باستخدام الكرة الجسيمية"));
    }
    @Test void doesNotCaptureOrdinaryImageRequestsOrOrbQuestions() {
        assertTrue(OrbShapeRequest.matches("Generate me a picture of a temple"));
        assertTrue(OrbShapeRequest.matches("Generate me a whale"));
        assertTrue(OrbShapeRequest.matches("Generate a temple"));
        assertFalse(OrbShapeRequest.matches("Generate a UML class diagram"));
        assertFalse(OrbShapeRequest.matches("What are orbs?"));
        assertFalse(OrbShapeRequest.matches("Create a temple"));
        assertFalse(OrbShapeRequest.matches(null));
    }
}
