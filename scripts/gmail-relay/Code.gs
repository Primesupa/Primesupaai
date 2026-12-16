/**
 * Primesupa / Fleur Byte Gmail relay.
 * Deploy as a Web app owned by hello.fleurbyte@gmail.com.
 * Store RELAY_SECRET in Script Properties; never hard-code it here.
 */

function doGet() {
  // Readiness probe only. It does not send mail or reveal account details.
  try {
    MailApp.getRemainingDailyQuota(); // Forces the send-mail authorization check.
    return json_({ ok: true });
  } catch (error) {
    return json_({ ok: false, error: "mail_authorization_required" });
  }
}

function doPost(event) {
  try {
    const raw = event && event.postData && event.postData.contents || "{}";
    if (raw.length > 12000) return json_({ ok: false, error: "message_too_large" });
    const payload = JSON.parse(raw);
    const expected = PropertiesService.getScriptProperties().getProperty("RELAY_SECRET") || "";
    const supplied = String(payload.secret || "");
    if (!expected || !constantTimeEqual_(supplied, expected)) {
      return json_({ ok: false, error: "unauthorized" });
    }

    const to = String(payload.to || "").trim();
    const subject = cleanHeader_(payload.subject || "");
    const body = String(payload.body || "");
    const htmlBody = String(payload.htmlBody || "");
    const senderName = cleanHeader_(payload.senderName || "Fleur Byte Team");
    const replyTo = String(payload.replyTo || "").trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ||
        !subject || subject.length > 180 || !body || body.length > 8000 ||
        (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo))) {
      return json_({ ok: false, error: "invalid_message" });
    }

    const options = {
      to: to,
      subject: subject,
      body: body,
      htmlBody: htmlBody || undefined,
      name: senderName
    };
    if (replyTo) options.replyTo = replyTo;
    MailApp.sendEmail(options);
    return json_({ ok: true });
  } catch (error) {
    // Never return stack traces, message bodies, or secret values to the caller.
    return json_({ ok: false, error: "delivery_failed" });
  }
}

function constantTimeEqual_(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return difference === 0;
}

function cleanHeader_(value) {
  return String(value).replace(/[\r\n]/g, " ").trim().slice(0, 80);
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
