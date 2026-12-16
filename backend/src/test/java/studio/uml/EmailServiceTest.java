package studio.uml;

import org.junit.jupiter.api.Test;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class EmailServiceTest {
    @Test
    void smtpIsDisabledWhenRequiredSettingsAreMissing() {
        assertFalse(new EmailService(Map.of()).isConfigured());
        assertFalse(EmailService.disabled().isConfigured());
    }
    @Test
    void acceptsGmailRelayConfigurationOnlyWithHttpsUrlAndLongSecret() {
        EmailService email = new EmailService(Map.of(
            "EMAIL_PROVIDER", "gmail_relay",
            "GMAIL_RELAY_URL", "https://script.google.com/macros/s/AKfycb-test/exec",
            "GMAIL_RELAY_SECRET", "this-is-a-long-test-secret-with-more-than-32-characters",
            "MAIL_FROM", "hello.fleurbyte@gmail.com",
            "MAIL_FROM_NAME", "Fleur Byte Team"));
        assertTrue(email.isConfigured());
        assertEquals("gmail_apps_script", email.providerName());
    }
    @Test
    void rejectsGmailRelayUrlsThatAreNotGoogleHttpsWebApps() {
        EmailService email = new EmailService(Map.of(
            "EMAIL_PROVIDER", "gmail_relay",
            "GMAIL_RELAY_URL", "http://example.com/relay",
            "GMAIL_RELAY_SECRET", "this-is-a-long-test-secret-with-more-than-32-characters",
            "MAIL_FROM", "hello.fleurbyte@gmail.com"));
        assertFalse(email.isConfigured());
    }
    @Test
    void doesNotFallBackToSmtpWhenGmailRelayIsExplicitlySelected() {
        EmailService email = new EmailService(Map.of(
            "EMAIL_PROVIDER", "gmail_relay",
            "SMTP_HOST", "smtp.gmail.com", "SMTP_PORT", "587",
            "SMTP_USERNAME", "hello@example.com", "SMTP_PASSWORD", "test-app-password",
            "MAIL_FROM", "hello@example.com"));
        assertFalse(email.isConfigured());
    }
    @Test
    void supportStatusEmailUsesBrandingEscapesTicketContentAndHasLifecycleCopy() {
        String html = EmailService.supportStatusEmailHtml("<Alice>", "PS-ABC234",
            "<script>alert(1)</script>", "new", "in_progress", "Our team is reviewing your request.");
        assertTrue(html.contains("PRIMESUPA"));
        assertTrue(html.contains("brand-mark.svg"));
        assertTrue(html.contains("PS-ABC234"));
        assertTrue(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
        assertFalse(html.contains("<script>alert(1)</script>"));
        assertTrue(html.contains("Please do not reply to this email."));
        assertTrue(html.contains("Fleurbyte. All rights reserved."));
        assertEquals("Waiting for your response", EmailService.supportStatusLabel("waiting_for_user"));
        assertEquals("Resolved", EmailService.supportStatusLabel("resolved"));
        assertEquals("Closed", EmailService.supportStatusLabel("closed"));
    }

    @Test
    void supportReplyEmailIsBrandedAndEscapesRequesterVisibleContent() {
        String html = EmailService.supportReplyEmailHtml("Alice", "PS-ABC234",
            "Billing <question>", "Hello <script>alert(1)</script>\\nWe are looking into this.");
        assertTrue(html.contains("PRIMESUPA"));
        assertTrue(html.contains("brand-mark.svg"));
        assertTrue(html.contains("PS-ABC234"));
        assertTrue(html.contains("Billing &lt;question&gt;"));
        assertTrue(html.contains("Hello &lt;script&gt;alert(1)&lt;/script&gt;"));
        assertFalse(html.contains("<script>alert(1)</script>"));
        assertTrue(html.contains("Fleurbyte. All rights reserved."));
    }

    @Test
    void acceptsGmailStartTlsConfigurationOnPaidSmtpHosts() {
        EmailService email = new EmailService(Map.of(
            "EMAIL_PROVIDER", "smtp", "SMTP_HOST", "smtp.gmail.com", "SMTP_PORT", "587",
            "SMTP_USERNAME", "hello@example.com", "SMTP_PASSWORD", "abcd efgh ijkl mnop",
            "MAIL_FROM", "hello@example.com"));
        assertTrue(email.isConfigured());
        assertEquals("smtp", email.providerName());
    }
}
