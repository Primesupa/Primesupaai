package studio.uml;

import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class DesktopSignInServiceTest {
    private static final AuthService.User USER =
        new AuthService.User("owner-a", "owner@example.test", "Owner", "", true);
    private static final String VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    private static final String CHALLENGE = DesktopSignInService.sha256Url(VERIFIER);

    @Test
    void challengeFormatIsPkceSha256Base64Url() {
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", CHALLENGE, "RFC 7636 appendix B vector");
        assertEquals(43, CHALLENGE.length());
        assertTrue(CHALLENGE.matches("[A-Za-z0-9_-]{43}"));
    }

    @Test
    void codeRedeemsOnceWithTheMatchingVerifier() {
        DesktopSignInService service = new DesktopSignInService();
        String code = service.issue(USER, CHALLENGE);
        assertNotNull(code);
        assertEquals(43, code.length());
        assertSame(USER, service.redeem(code, VERIFIER));
        assertNull(service.redeem(code, VERIFIER), "a code must be single use");
    }

    @Test
    void wrongVerifierBurnsTheCode() {
        DesktopSignInService service = new DesktopSignInService();
        String code = service.issue(USER, CHALLENGE);
        assertNull(service.redeem(code, "A".repeat(43)));
        assertNull(service.redeem(code, VERIFIER), "a failed attempt must not leave the code usable");
    }

    @Test
    void codesExpireAfterTwoMinutes() {
        AtomicLong now = new AtomicLong(1_000L);
        DesktopSignInService service = new DesktopSignInService(now::get);
        String code = service.issue(USER, CHALLENGE);
        now.addAndGet(DesktopSignInService.CODE_TTL_MILLIS + 1);
        assertNull(service.redeem(code, VERIFIER));
        assertEquals(0, service.pendingCount());
    }

    @Test
    void rejectsMalformedInput() {
        DesktopSignInService service = new DesktopSignInService();
        assertNull(service.issue(null, CHALLENGE));
        assertNull(service.issue(USER, null));
        assertNull(service.issue(USER, "short"));
        assertNull(service.issue(USER, "!".repeat(43)));
        assertNull(service.redeem("not-a-code", VERIFIER));
        assertNull(service.redeem(null, VERIFIER));
        String code = service.issue(USER, CHALLENGE);
        assertNull(service.redeem(code, "short"));
    }

    @Test
    void pendingStoreIsBounded() {
        DesktopSignInService service = new DesktopSignInService();
        for (int i = 0; i < DesktopSignInService.MAX_PENDING; i++) assertNotNull(service.issue(USER, CHALLENGE));
        assertNull(service.issue(USER, CHALLENGE));
    }

    @Test
    void requestsAreRateLimitedPerClient() {
        AtomicLong now = new AtomicLong(5_000L);
        DesktopSignInService service = new DesktopSignInService(now::get);
        for (int i = 0; i < DesktopSignInService.MAX_REQUESTS_PER_MINUTE; i++) assertTrue(service.allow("203.0.113.9"));
        assertFalse(service.allow("203.0.113.9"));
        assertTrue(service.allow("203.0.113.10"));
        now.addAndGet(61_000L);
        assertTrue(service.allow("203.0.113.9"));
    }
}
