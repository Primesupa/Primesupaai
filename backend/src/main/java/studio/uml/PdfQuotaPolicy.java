package studio.uml;

public final class PdfQuotaPolicy {
    private PdfQuotaPolicy() {}
    public static boolean allowed(long successfulLastHour, long successfulLastDay) {
        return successfulLastHour < 10 && successfulLastDay < 30;
    }
}
