import { MAIL_INVALID_MESSAGE, MailError } from "./errors.ts";

/** What a template returns. A template is a plain function of the caller's data. */
export interface MailContent {
  readonly subject: string;
  readonly text?: string;
  readonly html?: string;
}

export type MailTemplate<T> = (data: T) => MailContent;

export interface MailDriver {
  send(message: MailMessage): Promise<{ id: string }>;
}

export interface MailMessage extends MailContent {
  readonly from: string;
  readonly to: readonly string[];
  readonly replyTo?: string;
}

export interface MailEnvelope {
  readonly from?: string;
  readonly to: readonly string[] | string;
  readonly replyTo?: string;
}

/** Builds a message by calling `template`. Templates are not stored or queued. */
export function renderTemplate<T>(
  template: MailTemplate<T>,
  data: T,
  envelope: MailEnvelope,
): MailMessage {
  return messageFrom(template(data), envelope);
}

export function messageFrom(content: MailContent, envelope: MailEnvelope): MailMessage {
  const to = typeof envelope.to === "string" ? [envelope.to] : [...envelope.to];
  return validateMessage({
    from: envelope.from ?? "",
    to,
    replyTo: envelope.replyTo,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}

/** A trimmed header value, or `undefined` when blank. A line break could inject another header. */
function header(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (/[\r\n]/.test(value)) {
    throw new MailError(MAIL_INVALID_MESSAGE, "Mail headers cannot contain line breaks.");
  }
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  return trimmed;
}

/** A body kept exactly as written, or `undefined` when blank. */
function body(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === "" ? undefined : value;
}

/** Rejects a message that has no sender, recipient, subject, or body, or a header with a line break. */
export function validateMessage(message: MailMessage): MailMessage {
  const from = header(message.from);
  const to = message.to.flatMap((item) => {
    const trimmed = header(item);
    return trimmed === undefined ? [] : [trimmed];
  });
  const subject = header(message.subject);
  const text = body(message.text);
  const html = body(message.html);
  if (from === undefined || to.length === 0) {
    throw new MailError(
      MAIL_INVALID_MESSAGE,
      "Mail needs a from address and at least one recipient.",
    );
  }
  if (subject === undefined) {
    throw new MailError(MAIL_INVALID_MESSAGE, "Mail needs a subject.");
  }
  if (text === undefined && html === undefined) {
    throw new MailError(MAIL_INVALID_MESSAGE, "Mail needs text or html.");
  }
  return { from, to, subject, text, html, replyTo: header(message.replyTo) };
}
