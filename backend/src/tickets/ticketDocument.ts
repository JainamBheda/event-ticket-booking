import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

/** Everything printed on an e-ticket. */
export interface TicketDetails {
  code: string;
  /** What the QR code opens: the public page that checks the ticket. */
  verifyUrl: string;
  bookingId: number;
  holderName: string;
  eventName: string;
  venue: string;
  city: string | null;
  startsAt: string;
  endsAt: string | null;
  /** Shown when the event has several ticket types. */
  ticketTypeName: string | null;
  tickets: number;
  totalPriceCents: number;
  bookedAt: string;
  /** Where the event's details came from, e.g. "District", for imported events. */
  sourceName: string | null;
}

export const DEMO_NOTICE =
  'DEMO TICKET - NOT VALID FOR ENTRY. Booked with demo money on TicketNest, a portfolio project; ' +
  'it is not a ticket from the organiser.';

const TIME_ZONE = 'Asia/Kolkata';

/** "Saturday, 1 February 2030, 6:30 pm IST" (event times are shown in India time). */
export function formatIst(iso: string, style: 'full' | 'medium' = 'full'): string {
  const text = new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, dateStyle: style, timeStyle: 'short' })
    .format(new Date(iso))
    .replace(' at ', ', ');
  return `${text} IST`;
}

/** "INR 2,400.00" (the PDF's built-in fonts have no rupee sign). */
export function formatInr(cents: number): string {
  return `INR ${(cents / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "2 x Gold tickets" / "1 ticket" */
export function ticketSummary(tickets: number, typeName: string | null): string {
  return `${tickets} x ${typeName ? `${typeName} ` : ''}ticket${tickets === 1 ? '' : 's'}`;
}

/**
 * The built-in PDF fonts only cover Western European characters: keep those (and common typographic
 * punctuation), drop the rest, so names in other scripts never print as garbage.
 */
export function printable(text: string): string {
  return text
    .replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const INK = '#1c1917';
const MUTED = '#57534e';
const ACCENT = '#a3e635';

/** Renders the e-ticket as a one-page A5 PDF with a QR code. */
export async function renderTicketPdf(ticket: TicketDetails): Promise<Buffer> {
  const qr = await QRCode.toBuffer(ticket.verifyUrl, { errorCorrectionLevel: 'M', margin: 1, width: 360 });
  const doc = new PDFDocument({
    size: 'A5',
    margin: 36,
    info: { Title: `Ticket - ${printable(ticket.eventName)}`, Author: 'TicketNest', Subject: `Booking #${ticket.bookingId}` },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const { width } = doc.page;
  const left = 36;
  const contentWidth = width - 72;

  // Header band
  doc.rect(0, 0, width, 64).fill(INK);
  doc.fillColor('#fafaf9').font('Helvetica-Bold').fontSize(18).text('TicketNest', left, 23);
  doc.fillColor(ACCENT).fontSize(10).text('E-TICKET', left, 28, { width: contentWidth, align: 'right' });

  // Event
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(18).text(printable(ticket.eventName), left, 88, { width: contentWidth });
  doc.moveDown(0.4);
  doc.font('Helvetica').fontSize(10.5).fillColor(MUTED);
  doc.text(formatIst(ticket.startsAt), { width: contentWidth });
  if (ticket.endsAt) doc.text(`Until ${formatIst(ticket.endsAt, 'medium')}`, { width: contentWidth });
  const place = ticket.city && !ticket.venue.includes(ticket.city) ? `${ticket.venue}, ${ticket.city}` : ticket.venue;
  doc.text(printable(place), { width: contentWidth });

  // Booking details
  doc.moveDown(0.8);
  const rows: [string, string][] = [
    ['Tickets', ticketSummary(ticket.tickets, ticket.ticketTypeName && printable(ticket.ticketTypeName))],
    ['Paid', formatInr(ticket.totalPriceCents)],
    ['Ticket holder', printable(ticket.holderName)],
    ['Booking', `#${ticket.bookingId}, booked ${formatIst(ticket.bookedAt, 'medium')}`],
  ];
  const boxTop = doc.y;
  const rowHeight = 20;
  doc.roundedRect(left, boxTop, contentWidth, rows.length * rowHeight + 12, 8).lineWidth(0.8).strokeColor('#d6d3d1').stroke();
  rows.forEach(([label, value], index) => {
    const y = boxTop + 9 + index * rowHeight;
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(label, left + 12, y, { width: 90 });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(value, left + 104, y - 1, { width: contentWidth - 116 });
  });

  // QR code
  const qrSize = 150;
  const qrTop = boxTop + rows.length * rowHeight + 30;
  doc.image(qr, (width - qrSize) / 2, qrTop, { width: qrSize, height: qrSize });
  doc.font('Courier-Bold').fontSize(10).fillColor(INK).text(ticket.code, left, qrTop + qrSize + 8, { width: contentWidth, align: 'center' });
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text('Show this QR code at the entrance', { width: contentWidth, align: 'center' });

  // Demo notice
  const footer = [DEMO_NOTICE, ticket.sourceName ? `Event details from ${ticket.sourceName}.` : '']
    .filter(Boolean)
    .join(' ');
  doc.font('Helvetica').fontSize(7.5).fillColor('#78716c').text(footer, left, doc.page.height - 66, { width: contentWidth, align: 'center' });

  doc.end();
  return finished;
}
