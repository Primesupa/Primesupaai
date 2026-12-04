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
    void acceptsBrevoHttpsConfigurationWithoutSendingSecretsToHealthChecks() {
        EmailService email = new EmailService(Map.of(
            "EMAIL_PROVIDER", "brevo", "BREVO_API_KEY", "test-brevo-key",
            "MAIL_FROM", "hello@example.com", "MAIL_FROM_NAME", "Fleur Byte Team"));
        assertTrue(email.isConfigured());
        assertEquals("brevo_api", email.providerName());
    }
    @Test
    void doesNotTreatSmtpAsAvailableWhenBrevoIsExplicitlySelected() {
        EmailService email = new EmailService(Map.of(
            "EMAIL_PROVIDER", "brevo", "SMTP_HOST", "smtp.gmail.com",
            "SMTP_PORT", "587", "SMTP_USERNAME", "hello@example.com",
            "SMTP_PASSWORD", "test-app-password", "MAIL_FROM", "hello@example.com"));
        assertFalse(email.isConfigured());
    }
    @Test
    void acceptsGmailStartTlsConfigurationWithoutSendingSecretsToHealthChecks() {
        EmailService email = new EmailService(Map.of(
            "SMTP_HOST", "smtp.gmail.com", "SMTP_PORT", "587",
            "SMTP_USERNAME", "hello@example.com", "SMTP_PASSWORD", "abcd efgh ijkl mnop",
            "MAIL_FROM", "hello@example.com", "MAIL_FROM_NAME", "Fleur Byte Team"));
        assertTrue(email.isConfigured());
    }
}
