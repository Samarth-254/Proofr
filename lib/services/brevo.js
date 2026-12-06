import { stripFootnotes } from './composer.js';
import { maskEmail } from './email-intel.js';

/**
 * Server-side Brevo transactional test-send service.
 * SAFETY: Recipient is ALWAYS read from process.env.TEST_RECIPIENT_EMAIL.
 * The client can NEVER supply or override the recipient address.
 */
export async function sendTestEmail({ subject, body, fetchImpl = fetch }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderName = process.env.BREVO_SENDER_NAME || 'Footnote';
  const testRecipient = process.env.TEST_RECIPIENT_EMAIL;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || testRecipient;

  const cleanBody = stripFootnotes(body);
  const prefixedSubject = subject.startsWith('[Footnote test]')
    ? subject
    : `[Footnote test] ${subject}`;

  // Dry-run when Brevo API key or test recipient env var is missing
  if (!apiKey || !testRecipient) {
    return {
      mode: 'dry-run',
      status: 'dry-run',
      messageId: `dry-run-${Date.now()}`,
      recipientMasked: testRecipient ? maskEmail(testRecipient) : 'not-configured (dry-run)',
      subject: prefixedSubject,
      body: cleanBody,
    };
  }

  const payload = {
    ...(senderEmail ? { sender: { name: senderName, email: senderEmail } } : {}),
    to: [{ email: testRecipient }],
    subject: prefixedSubject,
    textContent: cleanBody,
    tags: ['footnote-test'],
    headers: {
      'X-Footnote-Test': 'true',
    },
  };

  const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const err = new Error(`Brevo API error (${res.status}): ${errText.slice(0, 160)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  return {
    mode: 'brevo',
    status: 'sent',
    messageId: data.messageId || `brevo-${Date.now()}`,
    recipientMasked: maskEmail(testRecipient),
    subject: prefixedSubject,
    body: cleanBody,
  };
}
