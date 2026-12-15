package studio.uml;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.List;
import org.bson.Document;
import org.junit.jupiter.api.Test;

class SupportTicketServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private static final class QuotaStore implements UsageQuotaService.Store {
        boolean limited;
        boolean unavailable;
        int hourly;
        int daily;
        String owner;
        int reservations;
        @Override public UsageQuotaService.Reservation reserve(UsageQuotaService.Kind kind, String ownerId,
                int hourlyLimit, int dailyLimit, int globalDailyCap, long nowMillis) {
            owner=ownerId;hourly=hourlyLimit;daily=dailyLimit;reservations++;
            if(unavailable)throw new IllegalStateException("database unavailable");
            if(limited)throw new UsageQuotaService.QuotaExceededException(UsageQuotaService.quotaMessage(kind));
            return UsageQuotaService.newReservation(kind,ownerId);
        }
        @Override public void commit(UsageQuotaService.Reservation reservation,long nowMillis) {}
        @Override public void release(UsageQuotaService.Reservation reservation,long nowMillis) {}
        @Override public long countToday(UsageQuotaService.Kind kind,String owner,long midnight,long now) { return 0; }
    }

    private static final class CapturingMailer implements SupportTicketService.Mailer {
        String teamRecipient,teamReplyTo,teamSubject,teamBody,confirmationRecipient;
        boolean fail;
        @Override public void sendTeam(String inbox,String replyTo,String subject,String body) throws Exception {
            if(fail)throw new Exception("mail unavailable");
            teamRecipient=inbox;teamReplyTo=replyTo;teamSubject=subject;teamBody=body;
        }
        @Override public void sendConfirmation(String recipient,String name,String ticketId,String inbox) throws Exception {
            if(fail)throw new Exception("mail unavailable");
            confirmationRecipient=recipient;
        }
    }

    private static ObjectNode request() {
        return JSON.createObjectNode().put("name","Alice").put("email","alice@example.test")
            .put("category","Bug report").put("subject","A chat action is stuck")
            .put("message","The chat action stays loading after I select it. I refreshed and tried again.")
            .put("includeTechnicalDetails",true);
    }

    @Test
    void emailAndCategoryStripNonLineBreakControlCharacters() {
        String control=Character.toString((char)0);
        ObjectNode input=request().put("email","alice"+control+"@example.test").put("category","Bug"+control+" report");
        var submission=SupportTicketService.validate(input,null,"Browser","1.0.0");
        assertEquals("alice@example.test",submission.email());
        assertEquals("Bug report",submission.category());
    }

    @Test
    void validationRejectsMissingFieldsAndUnsupportedCategories() {
        ObjectNode shortMessage=request().put("message","Too short");
        assertThrows(IllegalArgumentException.class,()->SupportTicketService.validate(shortMessage,null,"Browser","1.0.0"));
        ObjectNode invalidCategory=request().put("category","Billing");
        assertThrows(IllegalArgumentException.class,()->SupportTicketService.validate(invalidCategory,null,"Browser","1.0.0"));
    }

    @Test
    void validationRequiresANameAndValidEmail() {
        ObjectNode missingName=request().put("name","   ");
        assertThrows(IllegalArgumentException.class,()->SupportTicketService.validate(missingName,null,"Browser","1.0.0"));
        ObjectNode invalidEmail=request().put("email","not-an-email");
        assertThrows(IllegalArgumentException.class,()->SupportTicketService.validate(invalidEmail,null,"Browser","1.0.0"));
    }

    @Test
    void rejectsEmailAndSubjectHeaderInjection() {
        ObjectNode injectedSubject=request().put("subject","Hello\r\nBcc: victim@example.test");
        assertThrows(IllegalArgumentException.class,()->SupportTicketService.validate(injectedSubject,null,"Browser","1.0.0"));
        ObjectNode injectedEmail=request().put("email","alice@example.test\r\nBcc: victim@example.test");
        assertThrows(IllegalArgumentException.class,()->SupportTicketService.validate(injectedEmail,null,"Browser","1.0.0"));
    }

    @Test
    void honeypotIsSilentlyAcceptedAndDroppedWithoutQuotaStorageOrEmail() {
        QuotaStore quotaStore=new QuotaStore();List<Document> tickets=new ArrayList<>();CapturingMailer mailer=new CapturingMailer();
        ObjectNode bot=request().put("website","https://spam.invalid");
        var result=SupportTicketService.submit(bot,null,"203.0.113.8","Browser","1.0.0","support@example.test",
            new UsageQuotaService(quotaStore),tickets::add,mailer);
        assertTrue(result.dropped());assertTrue(result.ticketId().matches("PS-[A-HJ-NP-Z2-9]{6}"));
        assertTrue(tickets.isEmpty());assertEquals(0,quotaStore.reservations);assertNull(mailer.teamRecipient);
    }

    @Test
    void quotaLimitIsEnforcedBeforeTheTicketIsStored() {
        QuotaStore quotaStore=new QuotaStore();quotaStore.limited=true;List<Document> tickets=new ArrayList<>();
        assertThrows(UsageQuotaService.QuotaExceededException.class,()->SupportTicketService.submit(request(),null,
            "203.0.113.8","Browser","1.0.0","support@example.test",new UsageQuotaService(quotaStore),tickets::add,new CapturingMailer()));
        assertTrue(tickets.isEmpty());assertEquals(3,quotaStore.hourly);assertEquals(0,quotaStore.daily);
    }

    @Test
    void visitorTicketIsStoredAndOnlyTheConfiguredInboxAndSubmitterReceiveEmail() {
        QuotaStore quotaStore=new QuotaStore();List<Document> tickets=new ArrayList<>();CapturingMailer mailer=new CapturingMailer();
        var result=SupportTicketService.submit(request(),null,"203.0.113.8","Browser details","1.0.0",
            "hello@example.test",new UsageQuotaService(quotaStore),tickets::add,mailer);
        assertFalse(result.dropped());assertFalse(result.emailNoticeDelayed());assertEquals(1,tickets.size());
        Document ticket=tickets.get(0);assertEquals(result.ticketId(),ticket.getString("ticketId"));
        assertNull(ticket.get("ownerId"));assertEquals("new",ticket.getString("status"));
        assertEquals("alice@example.test",ticket.getString("email"));
        assertEquals("hello@example.test",mailer.teamRecipient);assertEquals("alice@example.test",mailer.teamReplyTo);
        assertEquals("alice@example.test",mailer.confirmationRecipient);
        assertTrue(mailer.teamSubject.startsWith("["+result.ticketId()+"] Bug report:"));
        assertTrue(mailer.teamBody.contains("Browser details"));assertEquals(3,quotaStore.hourly);
        assertTrue(quotaStore.owner.startsWith("visitor:"));
    }

    @Test
    void signedInTicketUsesAccountIdentityAndFivePerHourFifteenPerDayQuota() {
        QuotaStore quotaStore=new QuotaStore();List<Document> tickets=new ArrayList<>();
        AuthService.User user=new AuthService.User("owner-1","account@example.test","Account Name","",true);
        ObjectNode input=request().put("name","Spoofed Name").put("email","spoof@example.test");
        SupportTicketService.submit(input,user,"203.0.113.8","Browser","1.0.0","hello@example.test",
            new UsageQuotaService(quotaStore),tickets::add,new CapturingMailer());
        assertEquals("owner-1",tickets.get(0).getString("ownerId"));
        assertEquals("account@example.test",tickets.get(0).getString("email"));
        assertEquals("Account Name",tickets.get(0).getString("name"));
        assertEquals(5,quotaStore.hourly);assertEquals(15,quotaStore.daily);assertEquals("owner-1",quotaStore.owner);
    }

    @Test
    void emailFailureDoesNotDiscardTheStoredTicket() {
        QuotaStore quotaStore=new QuotaStore();List<Document> tickets=new ArrayList<>();CapturingMailer mailer=new CapturingMailer();mailer.fail=true;
        var result=SupportTicketService.submit(request(),null,"203.0.113.8","Browser","1.0.0","hello@example.test",
            new UsageQuotaService(quotaStore),tickets::add,mailer);
        assertTrue(result.emailNoticeDelayed());assertEquals(1,tickets.size());assertEquals("new",tickets.get(0).getString("status"));
    }

    @Test
    void quotaStoreFailureFailsClosedBeforeStoringTheTicket() {
        QuotaStore quotaStore=new QuotaStore();quotaStore.unavailable=true;List<Document> tickets=new ArrayList<>();
        assertThrows(IllegalStateException.class,()->SupportTicketService.submit(request(),null,"203.0.113.8",
            "Browser","1.0.0","hello@example.test",new UsageQuotaService(quotaStore),tickets::add,new CapturingMailer()));
        assertTrue(tickets.isEmpty());
    }
}
