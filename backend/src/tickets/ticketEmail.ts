import { DEMO_NOTICE, formatIst, formatInr, ticketSummary, type TicketDetails } from './ticketDocument';
import type { MailMessage } from './mailer';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** The email that carries an e-ticket, with the PDF attached. */
export function ticketEmail(to: string, ticket: TicketDetails, pdf: Buffer): MailMessage {
  const what = ticketSummary(ticket.tickets, ticket.ticketTypeName);
  const when = formatIst(ticket.startsAt);
  const where = ticket.city && !ticket.venue.includes(ticket.city) ? `${ticket.venue}, ${ticket.city}` : ticket.venue;
  const firstName = ticket.holderName.split(' ')[0];

  const text = [
    `Hi ${firstName},`,
    '',
    `Your e-ticket for ${ticket.eventName} is attached.`,
    '',
    `When:    ${when}`,
    `Where:   ${where}`,
    `Tickets: ${what}`,
    `Paid:    ${formatInr(ticket.totalPriceCents)}`,
    `Booking: #${ticket.bookingId} (ticket code ${ticket.code})`,
    '',
    `Show the QR code on the ticket at the entrance. Check the ticket online: ${ticket.verifyUrl}`,
    '',
    DEMO_NOTICE,
  ].join('\n');

  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#78716c">${label}</td><td style="padding:4px 0;font-weight:600">${escapeHtml(value)}</td></tr>`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#f5f5f4;font-family:Helvetica,Arial,sans-serif;color:#1c1917">
<div style="max-width:520px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e7e5e4">
  <div style="background:#1c1917;color:#fafaf9;padding:18px 24px;font-size:20px;font-weight:700">TicketNest <span style="color:#a3e635;font-size:12px;letter-spacing:2px;float:right;margin-top:6px">E-TICKET</span></div>
  <div style="padding:24px">
    <p style="margin:0 0 12px">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px">Your e-ticket for <strong>${escapeHtml(ticket.eventName)}</strong> is attached as a PDF.</p>
    <table style="border-collapse:collapse;font-size:14px">
      ${row('When', when)}${row('Where', where)}${row('Tickets', what)}${row('Paid', formatInr(ticket.totalPriceCents))}${row('Booking', `#${ticket.bookingId}`)}
    </table>
    <p style="margin:20px 0 8px">Show the QR code on the ticket at the entrance.</p>
    <p style="margin:0 0 20px"><a href="${escapeHtml(ticket.verifyUrl)}" style="color:#1c1917;font-weight:600">Check your ticket online</a></p>
    <p style="margin:0;padding:12px;background:#f5f5f4;border-radius:10px;font-size:12px;color:#57534e">${escapeHtml(DEMO_NOTICE)}</p>
  </div>
</div>
</body></html>`;

  return {
    to,
    // Event names can come from scraped pages: never let one break out of the header line.
    subject: `Your tickets: ${ticket.eventName} - ${when}`.replace(/[\r\n]+/g, ' '),
    text,
    html,
    attachments: [{ filename: `ticket-${ticket.bookingId}.pdf`, content: pdf, contentType: 'application/pdf' }],
  };
}
