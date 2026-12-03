package studio.uml;

/**
 * Compatibility boundary retained for older callers.
 * Primesupa is a general-purpose assistant with a strong UML speciality.
 * Never block ordinary user questions here; tools enforce their own input rules.
 */
public final class UmlDomainGuard {
    public boolean isAllowed(String userMessage) {
        return userMessage != null && !userMessage.isBlank();
    }

    public String rejectionMessage() {
        return "Please enter a question or message and I'll do my best to help.";
    }
}
