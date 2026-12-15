package studio.uml;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.mail.Authenticator;
import jakarta.mail.Message;
import jakarta.mail.PasswordAuthentication;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Properties;

/** Transactional email via the owner's Gmail Apps Script HTTPS relay or SMTP on paid hosts. */
public final class EmailService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final String provider, host, username, password, from, fromName, relayUrl, relaySecret;
    private final int port;
    private final HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(8)).followRedirects(HttpClient.Redirect.NORMAL).build();

    public EmailService(java.util.Map<String, String> env) {
        provider = clean(first(env.get("EMAIL_PROVIDER"), "auto")).toLowerCase(java.util.Locale.ROOT);
        host = clean(env.get("SMTP_HOST"));
        username = clean(env.get("SMTP_USERNAME"));
        password = clean(env.get("SMTP_PASSWORD")).replaceAll("\\s+", "");
        from = clean(first(env.get("MAIL_FROM"), env.get("SMTP_FROM"), username));
        fromName = clean(first(env.get("MAIL_FROM_NAME"), env.get("SMTP_FROM_NAME"), "Fleur Byte Team"))
            .replaceAll("[\\r\\n]", " ");
        relayUrl = clean(env.get("GMAIL_RELAY_URL"));
        relaySecret = clean(env.get("GMAIL_RELAY_SECRET"));
        int parsedPort = 587;
        try { parsedPort = Integer.parseInt(clean(env.get("SMTP_PORT"))); } catch (Exception ignored) {}
        port = parsedPort;
    }

    private EmailService() {
        provider="disabled"; host=""; username=""; password=""; from=""; fromName="";
        relayUrl=""; relaySecret=""; port=587;
    }

    public static EmailService disabled() { return new EmailService(); }

    public String providerName() {
        if (useGmailRelay()) return "gmail_apps_script";
        if ("smtp".equals(provider) || "auto".equals(provider)) return "smtp";
        return "disabled";
    }

    public boolean isConfigured() {
        if (!validSender()) return false;
        if (useGmailRelay()) return validRelayUrl() && relaySecret.length() >= 32;
        return smtpConfigured();
    }

    private boolean useGmailRelay() {
        return "gmail_relay".equals(provider)
            || (!"smtp".equals(provider) && !relayUrl.isBlank());
    }

    private boolean validRelayUrl() {
        try {
            URI uri = URI.create(relayUrl);
            return "https".equalsIgnoreCase(uri.getScheme())
                && "script.google.com".equalsIgnoreCase(uri.getHost())
                && uri.getPath() != null && uri.getPath().startsWith("/macros/s/")
                && uri.getPath().endsWith("/exec") && uri.getQuery() == null && uri.getFragment() == null;
        } catch (Exception error) { return false; }
    }

    private boolean smtpConfigured() {
        return !host.isBlank() && !username.isBlank() && !password.isBlank()
            && port > 0 && port <= 65535;
    }

    private boolean validSender() {
        if (from.isBlank()) return false;
        try { new InternetAddress(from, true).validate(); return true; }
        catch (Exception error) { return false; }
    }

    public void sendVerificationCode(String recipient, String displayName, String code) throws Exception {
        send(recipient, greeting(displayName), "Verify your Primesupa email address",
            "Hello " + greeting(displayName) + ",\n\nYour Primesupa verification code is: " + code
            + "\n\nThis code expires in 10 minutes and can only be used once. If you did not create this account, you can ignore this email.\n\n— Primesupa");
    }

    public void sendPasswordResetCode(String recipient, String displayName, String code) throws Exception {
        send(recipient, greeting(displayName), "Your Primesupa password reset code",
            "Hello " + greeting(displayName) + ",\n\nYour Primesupa password reset code is: " + code
            + "\n\nThis code expires in 10 minutes and can only be used once. If you did not request a password reset, ignore this email and your password will remain unchanged.\n\n— Primesupa");
    }

    public void sendGoogleOnlyAccountNotice(String recipient, String displayName) throws Exception {
        send(recipient, greeting(displayName), "Sign in to Primesupa with Google",
            "Hello " + greeting(displayName) + ",\n\nYour Primesupa account uses Google sign-in, so it has no password to reset. Use 'Continue with Google' to sign in.\n\n— Primesupa");
    }

    public void sendSupportTeamNotification(String supportInbox, String replyTo, String subject, String body) throws Exception {
        send(supportInbox, "Primesupa support", subject, body, replyTo);
    }

    public void sendSupportConfirmation(String recipient, String displayName, String ticketId, String supportInbox) throws Exception {
        String body = "Hello " + greeting(displayName) + ",\n\nWe received your support request. "
            + "Your ticket ID is " + ticketId + ".\n\nWe'll reply to your email.\n\n— Primesupa";
        send(recipient, greeting(displayName), "We received your Primesupa support request", body, supportInbox);
    }

    /** Checks relay readiness without sending an email. */
    public String verifyConnectionStatus() {
        if (!isConfigured()) return "not_configured";
        if (useGmailRelay()) {
            try {
                HttpRequest request = HttpRequest.newBuilder(URI.create(relayUrl))
                    .timeout(Duration.ofSeconds(15)).GET().build();
                HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() != 200) return "failed_relay_http_" + response.statusCode();
                return JSON.readTree(response.body()).path("ok").asBoolean()
                    ? "gmail_relay_ready" : "gmail_relay_not_ready";
            } catch (Exception error) {
                return "failed_" + rootCause(error).getClass().getSimpleName();
            }
        }
        Transport transport = null;
        try {
            transport = createSmtpSession().getTransport("smtp");
            transport.connect(host, port, username, password);
            return transport.isConnected() ? "smtp_connected" : "smtp_not_connected";
        } catch (Exception error) {
            return "failed_" + rootCause(error).getClass().getSimpleName();
        } finally {
            if (transport != null) {
                try { transport.close(); } catch (Exception ignored) {}
            }
        }
    }

    private void send(String recipient, String recipientName, String subject, String body) throws Exception {
        send(recipient, recipientName, subject, body, from);
    }

    private void send(String recipient, String recipientName, String subject, String body, String replyTo) throws Exception {
        if (!isConfigured()) throw new IllegalStateException("EMAIL_PROVIDER_NOT_CONFIGURED");
        String safeReplyTo = validReplyTo(replyTo) ? replyTo : from;
        if (useGmailRelay()) sendWithGmailRelay(recipient, recipientName, subject, body, safeReplyTo);
        else sendWithSmtp(recipient, subject, body, safeReplyTo);
    }

    private void sendWithGmailRelay(String recipient, String recipientName, String subject, String body, String replyTo) throws Exception {
        ObjectNode payload = JSON.createObjectNode();
        payload.put("secret", relaySecret);
        payload.put("to", recipient);
        payload.put("recipientName", recipientName);
        payload.put("subject", subject);
        payload.put("body", body);
        payload.put("senderName", fromName);
        payload.put("replyTo", replyTo);
        HttpRequest request = HttpRequest.newBuilder(URI.create(relayUrl))
            .timeout(Duration.ofSeconds(25)).header("content-type", "application/json")
            .header("accept", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(payload))).build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300)
            throw new IllegalStateException("GMAIL_RELAY_HTTP_" + response.statusCode());
        var result = JSON.readTree(response.body());
        if (!result.path("ok").asBoolean()) {
            String providerError = result.path("error").asText("delivery_failed")
                .toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9_:-]", "_");
            if (!providerError.matches("[A-Z0-9_:-]{1,60}")) providerError = "UNKNOWN";
            throw new IllegalStateException("GMAIL_RELAY_" + providerError);
        }
    }

    private void sendWithSmtp(String recipient, String subject, String body, String replyTo) throws Exception {
        Session session = createSmtpSession();
        MimeMessage message = new MimeMessage(session);
        message.setFrom(new InternetAddress(from, fromName, StandardCharsets.UTF_8.name()));
        message.setRecipients(Message.RecipientType.TO, InternetAddress.parse(recipient, true));
        message.setReplyTo(new jakarta.mail.Address[] { new InternetAddress(replyTo, true) });
        message.setSubject(subject, StandardCharsets.UTF_8.name());
        message.setText(body, StandardCharsets.UTF_8.name());
        message.setSentDate(new java.util.Date());
        Transport.send(message);
    }

    private static boolean validReplyTo(String value) {
        if (value == null || value.isBlank() || value.contains("\r") || value.contains("\n")) return false;
        try { new InternetAddress(value, true).validate(); return true; }
        catch (Exception invalid) { return false; }
    }

    private Session createSmtpSession() {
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

    private static Throwable rootCause(Throwable error) {
        Throwable current = error;
        while (current.getCause() != null && current.getCause() != current) current = current.getCause();
        return current;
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
