package studio.uml;

import jakarta.mail.Authenticator;
import jakarta.mail.Message;
import jakarta.mail.PasswordAuthentication;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;

import java.nio.charset.StandardCharsets;
import java.util.Properties;

/** Small SMTP sender for account verification and password recovery. */
public final class EmailService {
    private final String host, username, password, from, fromName;
    private final int port;

    public EmailService(java.util.Map<String, String> env) {
        host = clean(env.get("SMTP_HOST"));
        username = clean(env.get("SMTP_USERNAME"));
        password = clean(env.get("SMTP_PASSWORD")).replaceAll("\\s+", "");
        from = clean(first(env.get("MAIL_FROM"), env.get("SMTP_FROM"), username));
        fromName = clean(first(env.get("MAIL_FROM_NAME"), env.get("SMTP_FROM_NAME"), "Primesupa")).replaceAll("[\\r\\n]", " ");
        int parsedPort = 587;
        try { parsedPort = Integer.parseInt(clean(env.get("SMTP_PORT"))); } catch (Exception ignored) {}
        port = parsedPort;
    }

    private EmailService() { host=""; username=""; password=""; from=""; fromName=""; port=587; }
    public static EmailService disabled() { return new EmailService(); }
    public boolean isConfigured() {
        if (host.isBlank() || username.isBlank() || password.isBlank() || from.isBlank() || port < 1 || port > 65535) return false;
        try { new InternetAddress(from, true).validate(); return true; }
        catch (Exception error) { return false; }
    }

    public void sendVerificationCode(String recipient, String displayName, String code) throws Exception {
        send(recipient, "Verify your Primesupa email address",
            "Hello " + greeting(displayName) + ",\n\nYour Primesupa verification code is: " + code
            + "\n\nThis code expires in 10 minutes and can only be used once. If you did not create this account, you can ignore this email.\n\n— Primesupa");
    }

    public void sendPasswordResetCode(String recipient, String displayName, String code) throws Exception {
        send(recipient, "Your Primesupa password reset code",
            "Hello " + greeting(displayName) + ",\n\nYour Primesupa password reset code is: " + code
            + "\n\nThis code expires in 10 minutes and can only be used once. If you did not request a password reset, ignore this email and your password will remain unchanged.\n\n— Primesupa");
    }

    private Session createSession() {
        Properties props = new Properties();
        props.put("mail.smtp.host", host);
        props.put("mail.smtp.port", Integer.toString(port));
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.starttls.required", "true");
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
        return Session.getInstance(props, new Authenticator() {
            @Override protected PasswordAuthentication getPasswordAuthentication() {
                return new PasswordAuthentication(username, password);
            }
        });
    }

    /** Authenticates with SMTP without sending an email; returns only a safe status label. */
    public String verifyConnectionStatus() {
        if (!isConfigured()) return "not_configured";
        Transport transport = null;
        try {
            transport = createSession().getTransport("smtp");
            transport.connect(host, port, username, password);
            return transport.isConnected() ? "connected" : "not_connected";
        } catch (Exception error) {
            return "failed_" + error.getClass().getSimpleName();
        } finally {
            if (transport != null) {
                try { transport.close(); } catch (Exception ignored) {}
            }
        }
    }

    public boolean verifyConnection() { return "connected".equals(verifyConnectionStatus()); }

    private void send(String recipient, String subject, String body) throws Exception {
        if (!isConfigured()) throw new IllegalStateException("SMTP_NOT_CONFIGURED");
        Session session = createSession();
        MimeMessage message = new MimeMessage(session);
        message.setFrom(new InternetAddress(from, fromName, StandardCharsets.UTF_8.name()));
        message.setRecipients(Message.RecipientType.TO, InternetAddress.parse(recipient, true));
        message.setSubject(subject, StandardCharsets.UTF_8.name());
        message.setText(body, StandardCharsets.UTF_8.name());
        message.setSentDate(new java.util.Date());
        Transport.send(message);
    }

    private static String greeting(String name) {
        String value = clean(name).replaceAll("[\\r\\n]", " ").strip();
        return value.isBlank() ? "there" : value.substring(0, Math.min(80, value.length()));
    }
    private static String first(String... values) {
        for (String value : values) if (value != null && !value.isBlank()) return value;
        return "";
    }
    private static String clean(String value) { return value == null ? "" : value.strip(); }
}
