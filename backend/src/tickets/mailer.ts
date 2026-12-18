import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import type { MailConfig } from '../config';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

export interface Mailer {
  /** True when messages really leave the server (SMTP); false when they are only kept locally. */
  readonly delivers: boolean;
  send(message: MailMessage): Promise<void>;
}

/**
 * How long to wait for the mail server before giving up, in milliseconds. Nodemailer's own defaults wait minutes,
 * which leaves a customer staring at a spinner when the server can't be reached (e.g. a blocked port).
 */
export const SMTP_TIMEOUTS = { connect: 10_000, greeting: 10_000, idle: 30_000 };

/** Sends through an SMTP server (e.g. a Brevo, Mailgun or Gmail account). */
export class SmtpMailer implements Mailer {
  readonly delivers = true;
  private readonly transport: Transporter;

  constructor(
    private readonly from: string,
    smtp: NonNullable<MailConfig['smtp']>,
    timeouts = SMTP_TIMEOUTS,
  ) {
    this.transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: timeouts.connect,
      greetingTimeout: timeouts.greeting,
      socketTimeout: timeouts.idle,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...message });
  }
}

/**
 * Without SMTP settings: writes each email to a folder as an .eml file (open it in any mail app),
 * so the ticket emails can be seen in development and demos without sending anything.
 */
export class OutboxMailer implements Mailer {
  readonly delivers = false;
  private readonly transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });

  constructor(
    private readonly from: string,
    private readonly dir: string,
    private readonly log: (line: string) => void = console.log,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const info = await this.transport.sendMail({ from: this.from, ...message });
    await mkdir(this.dir, { recursive: true });
    const name = `${new Date().toISOString().replace(/[:.]/g, '-')}-${message.to.replace(/[^a-z0-9]+/gi, '_')}.eml`;
    const path = join(this.dir, name);
    await writeFile(path, info.message as Buffer);
    this.log(`Email "${message.subject}" saved to ${resolve(path)} (set SMTP_HOST to send real email)`);
  }
}

export function createMailer(config: MailConfig): Mailer {
  return config.smtp ? new SmtpMailer(config.from, config.smtp) : new OutboxMailer(config.from, config.outboxDir);
}
