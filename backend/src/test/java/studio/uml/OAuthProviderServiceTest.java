package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import org.bson.Document;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Queue;

class OAuthProviderServiceTest {
    private static final String CALLBACK = "https://uml-studio-6lko.onrender.com/api/auth/github/callback";

    @Test
    void githubAuthorizationUsesPkceAndOnlyAcceptsPrimaryVerifiedEmail() {
        Fixture fixture = new Fixture("github");
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.10");
        assertTrue(start.authorizeUrl().contains("scope=read%3Auser+user%3Aemail"));
        assertTrue(start.authorizeUrl().contains("code_challenge_method=S256"));
        assertTrue(start.authorizeUrl().contains("code_challenge="));
        String verifier = fixture.states.values().iterator().next().getString("verifier");
        String expectedChallenge;
        try {
            expectedChallenge = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(
                java.security.MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (Exception error) { throw new IllegalStateException(error); }
        String actualChallenge = java.net.URLDecoder.decode(
            start.authorizeUrl().substring(start.authorizeUrl().indexOf("code_challenge=") + 15).split("&")[0],
            java.nio.charset.StandardCharsets.UTF_8);
        assertEquals(expectedChallenge, actualChallenge);
        assertEquals(43, start.stateValue().length());
        assertEquals(43, fixture.states.keySet().iterator().next().length());
        assertNotEquals(start.stateValue(), fixture.states.keySet().iterator().next());

        fixture.githubResponses(true);
        AuthService.Login login = fixture.service.callback("github", "mock-code", start.stateValue(),
            start.stateValue(), null, CALLBACK);
        assertEquals("verified@example.com", login.user().email());
        assertTrue(login.user().emailVerified());
        assertEquals("12345", fixture.accounts.byProvider.get("github:12345").getString("githubId"));
        assertTrue(fixture.transport.requests.get(0).body().contains("client_secret=MOCK_ONLY_NOT_A_SECRET"));
        assertTrue(fixture.transport.requests.get(0).body().contains("code_verifier="));
        assertFalse(login.sessionToken().contains("MOCK_ONLY_NOT_A_SECRET"));
    }

    @Test
    void rejectsMissingUnknownExpiredReplayedAndCookieMismatchedState() {
        Fixture fixture = new Fixture("github");
        assertEquals("invalid_state", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", null, null, null, CALLBACK)).code());
        String unknown = "A".repeat(43);
        assertEquals("invalid_state", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", unknown, unknown, null, CALLBACK)).code());

        OAuthProviderService.StartResult mismatch = fixture.service.start("github", CALLBACK, "198.51.100.11");
        assertEquals("invalid_state", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", mismatch.stateValue(), "B".repeat(43), null, CALLBACK)).code());
        assertEquals(1, fixture.states.size());

        OAuthProviderService.StartResult expired = fixture.service.start("github", CALLBACK, "198.51.100.12");
        fixture.expire(expired.stateValue());
        assertEquals("invalid_state", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", expired.stateValue(), expired.stateValue(), null, CALLBACK)).code());

        OAuthProviderService.StartResult replay = fixture.service.start("github", CALLBACK, "198.51.100.13");
        fixture.githubResponses(true);
        fixture.service.callback("github", "code", replay.stateValue(), replay.stateValue(), null, CALLBACK);
        assertEquals("invalid_state", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", replay.stateValue(), replay.stateValue(), null, CALLBACK)).code());
    }

    @Test
    void providerErrorIsRejectedBeforeTokenExchange() {
        Fixture fixture = new Fixture("github");
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.14");
        assertEquals("cancelled", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "", start.stateValue(), start.stateValue(), "access_denied", CALLBACK)).code());
        assertTrue(fixture.transport.requests.isEmpty());
    }

    @Test
    void githubWithoutPrimaryVerifiedEmailIsRefused() {
        Fixture fixture = new Fixture("github");
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.15");
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200, "{\"access_token\":\"access\"}"));
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200, "{\"id\":12345,\"login\":\"ayoub\",\"name\":\"Ayoub\"}"));
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200,
            "[{\"email\":\"unverified@example.com\",\"primary\":true,\"verified\":false},{\"email\":\"secondary@example.com\",\"primary\":false,\"verified\":true}]"));
        assertEquals("no_verified_email", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", start.stateValue(), start.stateValue(), null, CALLBACK)).code());
        assertTrue(fixture.accounts.byEmail.isEmpty());
    }

    @Test
    void discordRequiresVerifiedEmail() {
        Fixture fixture = new Fixture("discord");
        OAuthProviderService.StartResult start = fixture.service.start("discord",
            "https://uml-studio-6lko.onrender.com/api/auth/discord/callback", "198.51.100.16");
        assertTrue(start.authorizeUrl().contains("scope=identify+email"));
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200, "{\"access_token\":\"access\"}"));
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200,
            "{\"id\":\"discord-42\",\"username\":\"ayoub\",\"global_name\":\"Ayoub\",\"email\":\"not-verified@example.com\",\"verified\":false}"));
        assertEquals("no_verified_email", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("discord", "code", start.stateValue(), start.stateValue(), null,
                "https://uml-studio-6lko.onrender.com/api/auth/discord/callback")).code());
        assertTrue(fixture.accounts.byEmail.isEmpty());
    }


    @Test
    void discordVerifiedEmailCreatesVerifiedProviderAccount() {
        Fixture fixture = new Fixture("discord");
        String callback = "https://uml-studio-6lko.onrender.com/api/auth/discord/callback";
        OAuthProviderService.StartResult start = fixture.service.start("discord", callback, "198.51.100.22");
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200, "{\"access_token\":\"discord-access\"}"));
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(200,
            "{\"id\":\"discord-42\",\"username\":\"ayoub\",\"global_name\":\"Ayoub\",\"email\":\"discord@example.com\",\"verified\":true}"));
        AuthService.Login login = fixture.service.callback("discord", "code", start.stateValue(),
            start.stateValue(), null, callback);
        assertEquals("discord@example.com", login.user().email());
        assertTrue(login.user().emailVerified());
        assertEquals("discord-42", fixture.accounts.byProvider.get("discord:discord-42").getString("discordId"));
        assertTrue(fixture.accounts.byProvider.get("discord:discord-42")
            .getList("authProviders", String.class).contains("discord"));
    }

    @Test
    void linksExistingVerifiedAccountWithoutChangingItsPassword() {
        Fixture fixture = new Fixture("github");
        Document existing = fixture.accounts.addExisting("verified@example.com", true);
        existing.append("passwordHash", "existing-hash");
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.17");
        fixture.githubResponses(true);
        AuthService.Login login = fixture.service.callback("github", "code", start.stateValue(),
            start.stateValue(), null, CALLBACK);
        assertEquals(existing.getString("_id"), login.user().id());
        assertEquals("existing-hash", existing.getString("passwordHash"));
        assertEquals("12345", existing.getString("githubId"));
        assertEquals(0, fixture.accounts.revokedSessions);
    }

    @Test
    void preregisteredUnverifiedEmailLosesPasswordAndAllSessionsBeforeLinking() {
        Fixture fixture = new Fixture("github");
        Document existing = fixture.accounts.addExisting("verified@example.com", false);
        existing.append("passwordSalt", "old-salt").append("passwordHash", "attacker-chosen-hash")
            .append("passwordIterations", 600000);
        fixture.accounts.activeSessions = 3;
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.18");
        fixture.githubResponses(true);
        AuthService.Login login = fixture.service.callback("github", "code", start.stateValue(),
            start.stateValue(), null, CALLBACK);
        assertEquals(existing.getString("_id"), login.user().id());
        assertTrue(existing.getBoolean("emailVerified"));
        assertFalse(AuthService.hasUsablePasswordCredentials(existing));
        assertFalse(existing.containsKey("passwordHash"));
        assertEquals(3, fixture.accounts.revokedSessions);
        assertEquals(0, fixture.accounts.activeSessions);
    }

    @Test
    void existingProviderIdAlwaysResolvesToItsOriginalAccount() {
        Fixture fixture = new Fixture("github");
        Document existing = fixture.accounts.addExisting("verified@example.com", true);
        existing.put("githubId", "12345");
        fixture.accounts.byProvider.put("github:12345", existing);
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.19");
        fixture.githubResponses(true);
        AuthService.Login login = fixture.service.callback("github", "code", start.stateValue(),
            start.stateValue(), null, CALLBACK);
        assertEquals(existing.getString("_id"), login.user().id());
        assertEquals(0, fixture.accounts.linkCalls);
    }

    @Test
    void disabledProviderIsNotEnabledAndNeverStarts() {
        Fixture fixture = new Fixture("");
        assertFalse(fixture.service.githubEnabled());
        assertFalse(fixture.service.discordEnabled());
        assertEquals("disabled", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.start("github", CALLBACK, "198.51.100.20")).code());
    }


    @Test
    void authorizationStartIsRateLimitedPerIp() {
        Fixture fixture = new Fixture("github");
        for (int i = 0; i < 12; i++)
            fixture.service.start("github", CALLBACK, "203.0.113.200");
        assertEquals("rate_limited", assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.start("github", CALLBACK, "203.0.113.200")).code());
    }

    @Test
    void failuresNeverEchoProviderSecretsOrResponseBodies() {
        Fixture fixture = new Fixture("github");
        OAuthProviderService.StartResult start = fixture.service.start("github", CALLBACK, "198.51.100.21");
        fixture.transport.responses.add(new OAuthProviderService.HttpResult(401,
            "{\"error\":\"invalid_client\",\"client_secret\":\"MOCK_ONLY_NOT_A_SECRET\"}"));
        OAuthProviderService.OAuthException error = assertThrows(OAuthProviderService.OAuthException.class,
            () -> fixture.service.callback("github", "code", start.stateValue(), start.stateValue(), null, CALLBACK));
        assertFalse(error.getMessage().contains("MOCK_ONLY_NOT_A_SECRET"));
        assertFalse(error.getMessage().contains("invalid_client"));
        assertFalse(start.authorizeUrl().contains("MOCK_ONLY_NOT_A_SECRET"));
    }

    private static final class Fixture {
        final FakeStore accounts = new FakeStore();
        final FakeTransport transport = new FakeTransport();
        final OAuthProviderService service;
        final Map<String, Document> states = accounts.states;
        Fixture(String provider) {
            Map<String, String> env = provider.isBlank() ? Map.of() : provider.equals("github")
                ? Map.of("GITHUB_CLIENT_ID", "github-public-id", "GITHUB_CLIENT_SECRET", "MOCK_ONLY_NOT_A_SECRET")
                : Map.of("DISCORD_CLIENT_ID", "discord-public-id", "DISCORD_CLIENT_SECRET", "MOCK_ONLY_NOT_A_SECRET");
            service = new OAuthProviderService(env, accounts, accounts, account ->
                new AuthService.Login(AuthService.user(account), "mock-session-token"), transport);
        }
        void githubResponses(boolean verified) {
            transport.responses.add(new OAuthProviderService.HttpResult(200, "{\"access_token\":\"mock-access\"}"));
            transport.responses.add(new OAuthProviderService.HttpResult(200,
                "{\"id\":12345,\"login\":\"ayoub\",\"name\":\"Ayoub\"}"));
            transport.responses.add(new OAuthProviderService.HttpResult(200, verified
                ? "[{\"email\":\"verified@example.com\",\"primary\":true,\"verified\":true}]"
                : "[{\"email\":\"verified@example.com\",\"primary\":true,\"verified\":false}]"));
        }
        void expire(String state) {
            states.put(stateHashFor(state), new Document("_id", stateHashFor(state))
                .append("provider", "github").append("verifier", "expired-verifier")
                .append("expiresAt", new Date(System.currentTimeMillis() - 1000)));
        }
        String stateHashFor(String state) {
            try {
                byte[] hash = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(state.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(hash);
            } catch (Exception error) { throw new IllegalStateException(error); }
        }
    }

    private static final class FakeTransport implements OAuthProviderService.HttpTransport {
        final Queue<OAuthProviderService.HttpResult> responses = new ArrayDeque<>();
        final List<Request> requests = new ArrayList<>();
        @Override public OAuthProviderService.HttpResult send(String method, URI uri,
                Map<String, String> headers, String body, Duration timeout) {
            requests.add(new Request(method, uri.toString(), headers, body, timeout));
            OAuthProviderService.HttpResult response = responses.poll();
            if (response == null) throw new IllegalStateException("No mocked provider response.");
            return response;
        }
    }
    private record Request(String method, String uri, Map<String, String> headers, String body, Duration timeout) {}

    private static final class FakeStore implements OAuthProviderService.StateStore, OAuthProviderService.AccountStore {
        final Map<String, Document> states = new HashMap<>();
        final Map<String, Document> byEmail = new HashMap<>();
        final Map<String, Document> byProvider = new HashMap<>();
        int revokedSessions;
        int activeSessions;
        int linkCalls;

        @Override public void save(Document state) { states.put(state.getString("_id"), state); }
        @Override public Document consume(String hash, Date now) {
            Document found = states.get(hash);
            if (found == null || found.getDate("expiresAt") == null || !found.getDate("expiresAt").after(now)) return null;
            return states.remove(hash);
        }
        @Override public Document findByProvider(String provider, String providerId) {
            return byProvider.get(provider + ":" + providerId);
        }
        @Override public Document findByEmail(String email) { return byEmail.get(email); }
        @Override public Document createProviderUser(Document account) {
            String provider = account.getList("authProviders", String.class).get(0);
            String providerId = account.getString(provider.equals("github") ? "githubId" : "discordId");
            if (byProvider.containsKey(provider + ":" + providerId)) throw new IllegalStateException("duplicate");
            byEmail.put(account.getString("email"), account);
            byProvider.put(provider + ":" + providerId, account);
            return account;
        }
        @Override public Document linkVerifiedProvider(String userId, String expectedEmail, String provider, String providerId, String name) {
            linkCalls++;
            Document account = byEmail.values().stream().filter(item -> userId.equals(item.getString("_id"))).findFirst().orElse(null);
            if (account == null || !expectedEmail.equals(account.getString("email")) || !Boolean.TRUE.equals(account.getBoolean("emailVerified"))) return null;
            account.put(provider.equals("github") ? "githubId" : "discordId", providerId);
            addProvider(account, provider);
            if (!Boolean.TRUE.equals(account.getBoolean("displayNameCustom"))) account.put("displayName", name);
            byProvider.put(provider + ":" + providerId, account);
            return account;
        }
        @Override public Document secureLinkUnverifiedProvider(String userId, String expectedEmail, String provider, String providerId, String name) {
            linkCalls++;
            Document account = byEmail.values().stream().filter(item -> userId.equals(item.getString("_id"))).findFirst().orElse(null);
            if (account == null || !expectedEmail.equals(account.getString("email")) || Boolean.TRUE.equals(account.getBoolean("emailVerified"))) return null;
            revokedSessions += activeSessions;
            activeSessions = 0;
            account.remove("passwordSalt");
            account.remove("passwordHash");
            account.remove("passwordIterations");
            account.put("emailVerified", true);
            account.put(provider.equals("github") ? "githubId" : "discordId", providerId);
            addProvider(account, provider);
            if (!Boolean.TRUE.equals(account.getBoolean("displayNameCustom"))) account.put("displayName", name);
            byProvider.put(provider + ":" + providerId, account);
            return account;
        }
        Document addExisting(String email, boolean verified) {
            Document account = new Document("_id", java.util.UUID.randomUUID().toString())
                .append("email", email).append("displayName", "Existing User")
                .append("emailVerified", verified).append("role", "USER")
                .append("authProviders", new ArrayList<>(List.of("password")));
            byEmail.put(email, account);
            return account;
        }
        private static void addProvider(Document account, String provider) {
            List<String> providers = account.getList("authProviders", String.class);
            if (providers == null) providers = new ArrayList<>();
            else providers = new ArrayList<>(providers);
            if (!providers.contains(provider)) providers.add(provider);
            account.put("authProviders", providers);
        }
    }
}
