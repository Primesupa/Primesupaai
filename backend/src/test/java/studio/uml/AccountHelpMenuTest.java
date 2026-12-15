package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

class AccountHelpMenuTest {
    @Test
    void helpMenuLinksAreOrderedAndOpenPublicSupportPagesSafely() throws Exception {
        String html = Files.readString(Path.of("..", "frontend", "index.html"));
        int start = html.indexOf("<div class=\"account-help-menu\" id=\"accountHelpMenu\"");
        assertTrue(start >= 0, "Account Help submenu must exist");
        int end = html.indexOf("</div>", start);
        assertTrue(end > start, "Account Help submenu must be closed");
        String menu = html.substring(start, end);

        List<String> orderedItems = List.of(
            "href=\"/help\"",
            "href=\"/help/release-notes\"",
            "data-help-action=\"shortcuts\"",
            "href=\"/terms\"",
            "href=\"/privacy\"",
            "href=\"/help/contact\"",
            "data-help-action=\"about\""
        );
        int previous = -1;
        for (String item : orderedItems) {
            int position = menu.indexOf(item);
            assertTrue(position > previous, "Help menu item is missing or out of order: " + item);
            previous = position;
        }
        assertTrue(menu.contains("data-help-back"), "Mobile submenu Back row must remain");

        for (String path : List.of("/help", "/help/release-notes", "/help/contact")) {
            int position = menu.indexOf("href=\"" + path + "\"");
            String anchor = menu.substring(Math.max(0, position - 100), Math.min(menu.length(), position + 260));
            assertTrue(anchor.contains("target=\"_blank\""), path + " must open in a new tab");
            assertTrue(anchor.contains("rel=\"noopener noreferrer\""), path + " must use safe new-tab rel values");
        }
        String app = Files.readString(Path.of("..", "frontend", "app.js"));
        assertTrue(app.contains("Primesupa is an AI assistant developed by Fleurbyte"));
    }
}
