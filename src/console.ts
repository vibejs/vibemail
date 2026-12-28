import { randomUUID } from "node:crypto";
import { MAIL_CONSOLE_IN_PRODUCTION, MailError } from "./errors.ts";
import type { MailDriver } from "./message.ts";

export interface ConsoleDriverOptions {
  readonly log?: (line: string) => void;
  /** Accepts that no mail is delivered in production. */
  readonly allowInProduction?: boolean;
}

/**
 * Prints the message and delivers nothing. It throws when `NODE_ENV` is `production`, unless
 * `allowInProduction` is `true`. There is no queue.
 */
export function consoleDriver(options: ConsoleDriverOptions = {}): MailDriver {
  if (process.env.NODE_ENV === "production" && !options.allowInProduction) {
    throw new MailError(
      MAIL_CONSOLE_IN_PRODUCTION,
      "The console driver delivers no mail. Use another driver in production, or set allowInProduction.",
    );
  }
  const log = options.log ?? ((line: string) => console.log(line));
  return {
    async send(message) {
      const id = randomUUID();
      log(JSON.stringify({ id, to: message.to, subject: message.subject }));
      return { id };
    },
  };
}
