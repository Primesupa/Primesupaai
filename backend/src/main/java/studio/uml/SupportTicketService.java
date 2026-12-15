package studio.uml;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.mail.internet.InternetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Date;
import java.util.Set;
import org.bson.Document;

/** Validates and persists user support requests without exposing their contents in logs. */
final class SupportTicketService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final char[] TICKET_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();
    private static final Set<String> CATEGORIES = Set.of(
        "Account and sign-in", "Chat", "Images", "PDFs and files",
        "Privacy or data request", "Bug report", "Feature request", "Other");

    interface TicketStore { void insert(Document ticket); }
    interface Mailer {
        void sendTeam(String supportInbox, String replyTo, String subject, String body) throws Exception;
        void sendConfirmation(String recipient, String displayName, String ticketId, String supportInbox) throws Exception;
    }
    record Submission(String name, String email, String category, String subject, String message,
                      Document technicalDetails) {}
    record Result(String ticketId, boolean emailNoticeDelayed, boolean dropped) {}

    private SupportTicketService() {}

    static boolean isHoneypot(JsonNode input) {
        return input != null && !input.path("website").asText("").isBlank();
    }

    static Result droppedResult() {
        return new Result(newTicketId(), false, true);
    }

    static Result submit(JsonNode input, AuthService.User user, String clientIp, String userAgent,
                         String appVersion, String supportInbox, UsageQuotaService quotas,
                         TicketStore store, Mailer mailer) {
        if (isHoneypot(input)) return droppedResult();
        Submission submission = validate(input, user, userAgent, appVersion);
        boolean signedIn = user != null;
        String quotaOwner = signedIn ? user.id() : visitorQuotaOwner(clientIp);
        UsageQuotaService.Reservation reservation = quotas.reserve(UsageQuotaService.Kind.SUPPORT,
            quotaOwner, signedIn ? 5 : 3, signedIn ? 15 : 0, 0);
        String ticketId = newTicketId();
        Document ticket = new Document("ticketId", ticketId)
            .append("ownerId", signedIn ? user.id() : null)
            .append("email", submission.email())
            .append("name", submission.name())
            .append("category", submission.category())
            .append("subject", submission.subject())
            .append("message", submission.message())
            .append("createdAt", new Date())
            .append("status", "new");
        if (submission.technicalDetails() != null) ticket.append("technicalDetails", submission.technicalDetails());
        try {
            store.insert(ticket);
        } catch (RuntimeException storageFailure) {
            try { quotas.release(reservation); } catch (RuntimeException ignored) {
                System.err.println("Support quota reservation cleanup failed (" + ignored.getClass().getSimpleName() + ").");
            }
            throw storageFailure;
        }
        try {
            quotas.commit(reservation);
        } catch (RuntimeException unavailable) {
            // The durable reservation remains leased and counts against the limit until its expiry.
            System.err.println("Support quota commit failed (" + unavailable.getClass().getSimpleName() + ").");
        }

        String subject = "[" + ticketId + "] " + submission.category() + ": " + submission.subject();
        String body = teamBody(ticketId, submission, signedIn ? user.id() : null);
        boolean delayed = false;
        try {
            mailer.sendTeam(supportInbox, submission.email(), subject, body);
        } catch (Exception failure) {
            delayed = true;
            System.err.println("Support team email delayed (" + failure.getClass().getSimpleName() + ").");
        }
        try {
            mailer.sendConfirmation(submission.email(), submission.name(), ticketId, supportInbox);
        } catch (Exception failure) {
            delayed = true;
            System.err.println("Support confirmation email delayed (" + failure.getClass().getSimpleName() + ").");
        }
        return new Result(ticketId, delayed, false);
    }

    static Submission validate(JsonNode input, AuthService.User user, String userAgent, String appVersion) {
        if (input == null || !input.isObject()) throw new IllegalArgumentException("Enter your support request.");
        String rawEmail = input.path("email").asText("");
        if (containsLineBreak(rawEmail))
            throw new IllegalArgumentException("Enter a valid email address.");
        String email = stripControls(user == null ? rawEmail : user.email(), false).strip();
        if (!validEmail(email)) throw new IllegalArgumentException("Enter a valid email address.");

        String suppliedSubject = input.path("subject").asText("");
        if (containsLineBreak(suppliedSubject))
            throw new IllegalArgumentException("Subject must be a single line.");
        String subject = stripControls(suppliedSubject, false).strip();
        if (subject.length() < 3 || subject.length() > 160)
            throw new IllegalArgumentException("Subject must be between 3 and 160 characters.");

        String rawMessage = input.path("message").asText("");
        String message = stripControls(rawMessage.replace("\r\n", "\n").replace('\r', '\n'), true).strip();
        if (message.length() < 20 || message.length() > 4000)
            throw new IllegalArgumentException("Message must be between 20 and 4000 characters.");

        String category = stripControls(input.path("category").asText(""), false).strip();
        if (!CATEGORIES.contains(category)) throw new IllegalArgumentException("Choose a valid support category.");

        String rawName = user == null ? input.path("name").asText("") : user.displayName();
        String name = stripControls(rawName, false).strip();
        if (name.isBlank()) throw new IllegalArgumentException("Enter your name.");
        if (name.length() > 100) throw new IllegalArgumentException("Name must be 100 characters or fewer.");

        Document technical = null;
        if (input.path("includeTechnicalDetails").asBoolean(false)) {
            technical = new Document("browser", stripControls(userAgent == null ? "" : userAgent, false).strip())
                .append("appVersion", stripControls(appVersion == null ? "unknown" : appVersion, false).strip());
            if (technical.getString("browser").length() > 500)
                technical.put("browser", technical.getString("browser").substring(0, 500));
            if (technical.getString("appVersion").length() > 80)
                technical.put("appVersion", technical.getString("appVersion").substring(0, 80));
        }
        return new Submission(name, email, category, subject, message, technical);
    }

    static String visitorQuotaOwner(String ip) {
        // IP-based limiting is best effort: proxy headers may be absent, rewritten or unavailable.
        String value = ip == null || ip.isBlank() ? "unknown" : ip.strip();
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return "visitor:" + java.util.HexFormat.of().formatHex(digest);
        } catch (Exception impossible) {
            throw new IllegalStateException("Support rate limiting is unavailable.");
        }
    }

    static String newTicketId() {
        StringBuilder value = new StringBuilder("PS-");
        for (int i = 0; i < 6; i++) value.append(TICKET_ALPHABET[RANDOM.nextInt(TICKET_ALPHABET.length)]);
        return value.toString();
    }

    private static String teamBody(String ticketId, Submission submission, String ownerId) {
        StringBuilder body = new StringBuilder()
            .append("Primesupa support request\n\n")
            .append("Ticket: ").append(ticketId).append('\n')
            .append("Name: ").append(submission.name()).append('\n')
            .append("Email: ").append(submission.email()).append('\n')
            .append("Category: ").append(submission.category()).append('\n')
            .append("Subject: ").append(submission.subject()).append('\n');
        if (ownerId != null) body.append("Account ID: ").append(ownerId).append('\n');
        if (submission.technicalDetails() != null) {
            body.append("\nTechnical details\n")
                .append("Browser: ").append(submission.technicalDetails().getString("browser")).append('\n')
                .append("App version: ").append(submission.technicalDetails().getString("appVersion")).append('\n');
        }
        return body.append("\nMessage\n").append(submission.message()).append('\n').toString();
    }

    private static boolean validEmail(String value) {
        if (value == null || value.isBlank() || value.length() > 254 || containsLineBreak(value)) return false;
        try {
            InternetAddress address = new InternetAddress(value, true);
            address.validate();
            return value.equals(address.getAddress()) && value.matches(
                "(?i)^[A-Z0-9.!#$%&'*+/=?_{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$");
        } catch (Exception invalid) { return false; }
    }

    private static boolean containsLineBreak(String value) {
        return value != null && (value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0);
    }

    private static String stripControls(String value, boolean preserveNewlines) {
        StringBuilder clean = new StringBuilder(value == null ? 0 : value.length());
        if (value == null) return "";
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (preserveNewlines && (ch == '\n' || ch == '\t')) { clean.append(ch); continue; }
            if (!Character.isISOControl(ch)) clean.append(ch);
        }
        return clean.toString();
    }
}
