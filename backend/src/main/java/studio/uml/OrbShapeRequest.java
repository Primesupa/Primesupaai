package studio.uml;

import java.util.regex.Pattern;

/** Detect explicit requests to turn a subject into the Living Orb's particle-only 3D geometry. */
final class OrbShapeRequest {
    private static final Pattern ACTION = Pattern.compile(
        "(?iu)\\b(create|generate|make|build|shape|morph|turn|transform|render|design)\\b|(?:أنشئ|اصنع|ارسم|ولّد|حوّل|حول)");
    private static final Pattern ORB = Pattern.compile(
        "(?iu)\\b(orbs?|particle\\s+orbs?|living\\s+orb|orb\\s+particles?)\\b|(?:الأجرام|الكرة\\s+الجسيمية|الأجرام\\s+الجسيمية)");
    private OrbShapeRequest() { }
    static boolean matches(String prompt) {
        return prompt != null && ACTION.matcher(prompt).find() && ORB.matcher(prompt).find();
    }
}
