package studio.uml;

import java.util.regex.Pattern;

/** Detect explicit requests to turn a subject into the Living Orb's particle-only 3D geometry. */
final class OrbShapeRequest {
    private static final Pattern ACTION = Pattern.compile(
        "(?iu)\\b(create|generate|make|build|shape|morph|turn|transform|render|design)\\b|(?:أنشئ|اصنع|ارسم|ولّد|حوّل|حول)");
    private static final Pattern ORB = Pattern.compile(
        "(?iu)\\b(orbs?|particle\\s+orbs?|living\\s+orb|orb\\s+particles?)\\b|(?:الأجرام|الكرة\\s+الجسيمية|الأجرام\\s+الجسيمية)");
    private static final Pattern VISUAL = Pattern.compile(
        "(?iu)\\b(image|pic(?:ture)?s?|photo|photograph|illustration|drawing|sketch|painting|artwork|wallpaper|poster|avatar|logo|temple|house|home|car|vehicle|whale|dolphin|fish|cat|dog|bird|dragon|castle|tree|flower|chair|table|robot|spaceship|airplane|plane|boat|ship|mountain|island|building|tower|bridge|statue|person|human|character)\\b|(?:صورة|تصميم|رسم|معبد|بيت|منزل|سيارة|حوت|قطة|كلب|طائر|تنين|قلعة|شجرة|زهرة|جسر|تمثال)");
    private static final Pattern IMAGE_INTENT = Pattern.compile(
        "(?iu)\\b(image|pic(?:ture)?s?|photo|photograph|illustration|drawing|sketch|painting|artwork|wallpaper|poster|avatar|logo)\\b|(?:صورة)");
    private OrbShapeRequest() { }
    static boolean matches(String prompt) {
        return prompt != null && ACTION.matcher(prompt).find()
            && (ORB.matcher(prompt).find()
                || (VISUAL.matcher(prompt).find() && !IMAGE_INTENT.matcher(prompt).find()));
    }
}
