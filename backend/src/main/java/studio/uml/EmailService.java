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
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMultipart;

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

    public void sendSupportStatusUpdate(String recipient, String displayName, String ticketId, String ticketSubject,
                                        String previousStatus, String newStatus, String noReplyAddress) throws Exception {
        String label = supportStatusLabel(newStatus);
        String description = supportStatusDescription(newStatus);
        String safeSubject = cleanHeader(ticketSubject, 160);
        String mailSubject = "Primesupa support update · " + ticketId + " · " + label;
        String nl = System.lineSeparator();
        String body = "Hello " + greeting(displayName) + "," + nl + nl + "There is an update to your Primesupa support request." + nl + nl
            + "Ticket: " + ticketId + nl + "Subject: " + safeSubject + nl + "Previous status: "
            + supportStatusLabel(previousStatus) + nl + "Current status: " + label + nl + nl + description
            + nl + nl + "This is an automated notification. Please do not reply to this email. "
            + "For assistance, open Primesupa and contact Support, quoting your ticket ID." + nl + nl
            + "© " + java.time.Year.now().getValue() + " Fleurbyte. All rights reserved." + nl + "— Primesupa Support";
        send(recipient, greeting(displayName), mailSubject, body, noReplyAddress,
            supportStatusEmailHtml(displayName, ticketId, safeSubject, previousStatus, newStatus, description));
    }

    public void sendSupportReply(String recipient, String displayName, String ticketId, String ticketSubject,
                                 String replyMessage, String noReplyAddress) throws Exception {
        String message = replyMessage == null ? "" : replyMessage.strip();
        if (message.isBlank() || message.length() > 8000) {
            throw new IllegalArgumentException("SUPPORT_REPLY_INVALID");
        }
        String safeSubject = cleanHeader(ticketSubject, 120);
        String mailSubject = cleanHeader("Re: [Primesupa " + ticketId + "] " + safeSubject, 180);
        String nl = System.lineSeparator();
        String body = "Hello " + greeting(displayName) + "," + nl + nl
            + "Our Primesupa Support team has replied to your request." + nl + nl
            + "Ticket: " + ticketId + nl + "Subject: " + safeSubject + nl + nl
            + message + nl + nl + "For further assistance, open Primesupa and choose Help → Contact Support. "
            + "Please include your ticket reference." + nl + nl
            + "© " + java.time.Year.now().getValue() + " Fleurbyte. All rights reserved." + nl + "— Primesupa Support";
        send(recipient, greeting(displayName), mailSubject, body, noReplyAddress,
            supportReplyEmailHtml(displayName, ticketId, safeSubject, message));
    }

    static String supportReplyEmailHtml(String displayName, String ticketId, String ticketSubject, String replyMessage) {
        String logo = "https://uml-studio-6lko.onrender.com/brand-mark.svg";
        String formattedMessage = htmlEscape(replyMessage).replace("\\r\\n", "\\n").replace("\\n", "<br>");
        return "<!doctype html><html><body style='margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#171717'>"
            + "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='background:#f3f4f6;padding:32px 12px'><tr><td align='center'>"
            + "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='max-width:620px;background:#fff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden'>"
            + "<tr><td style='background:#080808;padding:22px 28px'><table role='presentation' cellspacing='0' cellpadding='0'><tr>"
            + "<td style='background:#fff;border-radius:9px;padding:5px 8px'><img src='" + logo + "' width='54' height='29' alt='Primesupa logo' style='display:block;border:0'></td>"
            + "<td style='padding-left:12px;color:#fff;font-size:19px;font-weight:700;letter-spacing:1px'>PRIMESUPA</td></tr></table>"
            + "<div style='margin-top:7px;color:#a3a3a3;font-size:12px;letter-spacing:1.6px;text-transform:uppercase'>Message from support</div></td></tr>"
            + "<tr><td style='padding:32px 28px 26px'><p style='margin:0 0 9px;color:#737373;font-size:13px'>Hello "
            + htmlEscape(greeting(displayName)) + ",</p><h1 style='margin:0 0 13px;font-size:25px;line-height:1.25;color:#111'>A reply from Primesupa Support</h1>"
            + "<p style='margin:0 0 18px;color:#525252;font-size:14px;line-height:1.7'>Ticket <strong>" + htmlEscape(ticketId)
            + "</strong> · " + htmlEscape(ticketSubject) + "</p><div style='padding:20px;border:1px solid #e5e7eb;border-radius:12px;color:#262626;font-size:14px;line-height:1.8'>"
            + formattedMessage + "</div><p style='margin:22px 0 0;color:#525252;font-size:12px;line-height:1.7'>For further assistance, open Primesupa and choose Help → Contact Support. Include your ticket reference.</p>"
            + "<p style='margin:24px 0 0;color:#404040;font-size:14px;line-height:1.7'>Thank you for using Primesupa.<br><strong>Primesupa Support</strong></p></td></tr>"
            + "<tr><td style='padding:18px 28px;background:#fafafa;border-top:1px solid #eee;color:#8a8a8a;font-size:11px;line-height:1.6'>© "
            + java.time.Year.now().getValue() + " Fleurbyte. All rights reserved.<br>This is a service message from Primesupa.</td></tr>"
            + "</table></td></tr></table></body></html>";
    }

    static String supportStatusLabel(String status) {
        return switch (status == null ? "" : status) {
            case "new" -> "Open";
            case "in_progress" -> "In progress";
            case "waiting_for_user" -> "Waiting for your response";
            case "resolved" -> "Resolved";
            case "closed" -> "Closed";
            default -> "Updated";
        };
    }

    static String supportStatusDescription(String status) {
        return switch (status == null ? "" : status) {
            case "new" -> "Your request is in the support queue and is awaiting review.";
            case "in_progress" -> "Our support team is actively reviewing your request. We will keep you informed as work progresses.";
            case "waiting_for_user" -> "Our team needs additional information to continue. Please open Primesupa, choose Help → Contact Support, and reference this ticket.";
            case "resolved" -> "Our team has marked this request as resolved. If the issue remains, please contact Support again and reference this ticket.";
            case "closed" -> "This support request has been closed. If you still need assistance, open a new request in Primesupa and reference this ticket.";
            default -> "The status of your support request has been updated.";
        };
    }

    static String supportStatusEmailHtml(String displayName, String ticketId, String ticketSubject,
                                         String previousStatus, String newStatus, String description) {
        String logo = "https://uml-studio-6lko.onrender.com/brand-mark.svg";
        return "<!doctype html><html><body style='margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#171717'>"
            + "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='background:#f3f4f6;padding:32px 12px'><tr><td align='center'>"
            + "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='max-width:620px;background:#fff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden'>"
            + "<tr><td style='background:#080808;padding:22px 28px'><table role='presentation' cellspacing='0' cellpadding='0'><tr>"
            + "<td style='background:#fff;border-radius:9px;padding:5px 8px'><img src='" + logo + "' width='54' height='29' alt='Primesupa logo' style='display:block;border:0'></td>"
            + "<td style='padding-left:12px;color:#fff;font-size:19px;font-weight:700;letter-spacing:1px'>PRIMESUPA</td></tr></table>"
            + "<div style='margin-top:7px;color:#a3a3a3;font-size:12px;letter-spacing:1.6px;text-transform:uppercase'>Support team notification</div></td></tr>"
            + "<tr><td style='padding:32px 28px 26px'><p style='margin:0 0 9px;color:#737373;font-size:13px'>Hello " + htmlEscape(greeting(displayName)) + ",</p>"
            + "<h1 style='margin:0 0 13px;font-size:25px;line-height:1.25;color:#111'>Your support request has been updated</h1>"
            + "<p style='margin:0 0 24px;color:#525252;font-size:15px;line-height:1.7'>Our team has changed the status of your request. Here is the latest update.</p>"
            + "<div style='border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;margin-bottom:20px'>"
            + "<div style='color:#737373;font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase'>Ticket reference</div>"
            + "<div style='margin:5px 0 15px;font-size:18px;font-weight:700;color:#111'>" + htmlEscape(ticketId) + "</div>"
            + "<div style='font-size:14px;color:#525252;line-height:1.5'>" + htmlEscape(ticketSubject) + "</div>"
            + "<div style='margin-top:18px;padding-top:15px;border-top:1px solid #eee'><span style='color:#737373;font-size:12px'>Previous status</span>"
            + "<div style='margin-top:4px;color:#404040;font-size:14px'>" + htmlEscape(supportStatusLabel(previousStatus)) + "</div>"
            + "<div style='margin-top:13px;color:#737373;font-size:12px'>Current status</div>"
            + "<span style='display:inline-block;margin-top:6px;padding:7px 12px;border-radius:999px;background:#111;color:#fff;font-size:13px;font-weight:700'>"
            + htmlEscape(supportStatusLabel(newStatus)) + "</span></div></div>"
            + "<p style='margin:0;color:#404040;font-size:14px;line-height:1.75'>" + htmlEscape(description) + "</p>"
            + "<div style='margin-top:25px;padding:15px 17px;border-radius:10px;background:#f7f7f7;color:#525252;font-size:12px;line-height:1.7'>"
            + "<strong style='color:#222'>Please do not reply to this email.</strong><br>For further assistance, open Primesupa and choose Help → Contact Support. Include your ticket reference so our team can find your request.</div>"
            + "<p style='margin:24px 0 0;color:#404040;font-size:14px;line-height:1.7'>Thank you for using Primesupa.<br><strong>Primesupa Support</strong></p></td></tr>"
            + "<tr><td style='padding:18px 28px;background:#fafafa;border-top:1px solid #eee;color:#8a8a8a;font-size:11px;line-height:1.6'>© "
            + java.time.Year.now().getValue() + " Fleurbyte. All rights reserved.<br>This is an automated service message from Primesupa.</td></tr>"
            + "</table></td></tr></table></body></html>";
    }

    private static String htmlEscape(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace("\\\"", "&quot;").replace("'", "&#39;");
    }

    private static String cleanHeader(String value, int maxLength) {
        String clean = value == null ? "" : value.replaceAll("[\\r\\n]", " ").strip();
        return clean.length() <= maxLength ? clean : clean.substring(0, maxLength);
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
        send(recipient, recipientName, subject, body, replyTo, null);
    }

    private void send(String recipient, String recipientName, String subject, String body, String replyTo, String htmlBody) throws Exception {
        if (!isConfigured()) throw new IllegalStateException("EMAIL_PROVIDER_NOT_CONFIGURED");
        String safeReplyTo = validReplyTo(replyTo) ? replyTo : null;
        if (useGmailRelay()) sendWithGmailRelay(recipient, recipientName, subject, body, safeReplyTo, htmlBody);
        else sendWithSmtp(recipient, subject, body, safeReplyTo, htmlBody);
    }

    private void sendWithGmailRelay(String recipient, String recipientName, String subject, String body, String replyTo, String htmlBody) throws Exception {
        ObjectNode payload = JSON.createObjectNode();
        payload.put("secret", relaySecret);
        payload.put("to", recipient);
        payload.put("recipientName", recipientName);
        payload.put("subject", subject);
        payload.put("body", body);
        payload.put("senderName", fromName);
        if (validReplyTo(replyTo)) payload.put("replyTo", replyTo);
        if (htmlBody != null && !htmlBody.isBlank()) payload.put("htmlBody", htmlBody);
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


    private void sendWithSmtp(String recipient, String subject, String body, String replyTo, String htmlBody) throws Exception {
        Session session = createSmtpSession();
        MimeMessage message = new MimeMessage(session);
        message.setFrom(new InternetAddress(from, fromName, StandardCharsets.UTF_8.name()));
        message.setRecipients(Message.RecipientType.TO, InternetAddress.parse(recipient, true));
        if (validReplyTo(replyTo)) message.setReplyTo(new jakarta.mail.Address[] { new InternetAddress(replyTo, true) });
        message.setSubject(subject, StandardCharsets.UTF_8.name());
        if (htmlBody == null || htmlBody.isBlank()) message.setText(body, StandardCharsets.UTF_8.name());
        else {
            MimeBodyPart plain = new MimeBodyPart(); plain.setText(body, StandardCharsets.UTF_8.name());
            MimeBodyPart html = new MimeBodyPart(); html.setContent(htmlBody, "text/html; charset=UTF-8");
            MimeMultipart alternative = new MimeMultipart("alternative");
            alternative.addBodyPart(plain); alternative.addBodyPart(html); message.setContent(alternative);
        }
        message.setHeader("Auto-Submitted", "auto-generated");
        message.setHeader("X-Auto-Response-Suppress", "All");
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
