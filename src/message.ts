import { MAIL_INVALID_MESSAGE, MAIL_UNSAFE_HTML, MailError } from "./errors.ts";
import { MailHtml } from "./html.ts";

/** What a template returns. A template is a plain function of the caller's data. */
export interface MailContent {
  readonly subject: string;
  readonly text?: string;
  /** The result of the `html` tag. A plain string is refused, because its values are not escaped. */
  readonly html?: MailHtml;
}

export type MailTemplate<T> = (data: T) => MailContent;

export interface MailDriver {
  send(message: MailMessage): Promise<{ id: string }>;
}

export interface MailMessage extends Omit<MailContent, "html"> {
  readonly html?: string;
  readonly from: string;
  readonly to: readonly string[];
  readonly replyTo?: string;
  readonly idempotencyKey?: string;
}

export interface MailEnvelope {
  readonly from?: string;
  readonly to: readonly string[] | string;
  readonly replyTo?: string;
  /** The same key for every attempt to send this mail, so that a retry does not deliver it twice. */
  readonly idempotencyKey?: string;
}

const FIELDS = new Set(["from", "to", "replyTo", "idempotencyKey", "subject", "text", "html"]);

/** Builds a message by calling `template`. Templates are not stored or queued. */
export function renderTemplate<T>(
  template: MailTemplate<T>,
  data: T,
  envelope: MailEnvelope,
): MailMessage {
  return messageFrom(template(data), envelope);
}

export function messageFrom(content: MailContent, envelope: MailEnvelope): MailMessage {
  if (content.html !== undefined && !(content.html instanceof MailHtml)) {
    const message = "html must be the result of the html tag, or of trustHtml().";
    throw new MailError(MAIL_UNSAFE_HTML, message);
  }
  const to = typeof envelope.to === "string" ? [envelope.to] : [...envelope.to];
  return validateMessage({
    // An unknown field, such as cc, has to reach the check in validateMessage.
    ...content,
    ...envelope,
    from: envelope.from ?? "",
    to,
    replyTo: envelope.replyTo,
    idempotencyKey: envelope.idempotencyKey,
    subject: content.subject,
    text: content.text,
    html: content.html?.toString(),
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

/**
 * Rejects a message that has no sender, subject, or body, no recipient or an empty one, a header
 * with a line break, or a field that no driver sends.
 */
export function validateMessage(message: MailMessage): MailMessage {
  for (const [name, value] of Object.entries(message)) {
    if (value !== undefined && !FIELDS.has(name)) {
      throw new MailError(MAIL_INVALID_MESSAGE, `Mail cannot send the field "${name}".`);
    }
  }
  const from = header(message.from);
  const to = message.to.map((item) => {
    const recipient = header(item);
    if (recipient === undefined) throw new MailError(MAIL_INVALID_MESSAGE, "A recipient is empty.");
    return recipient;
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
  const idempotencyKey = header(message.idempotencyKey);
  return { from, to, subject, text, html, replyTo: header(message.replyTo), idempotencyKey };
}
