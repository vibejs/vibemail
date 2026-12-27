import type { MailContent, MailDriver, MailEnvelope } from "./message.ts";
import { messageFrom } from "./message.ts";

/** Sends mail through the configured driver. It does not queue. */
export class Mailer {
  private readonly driver: MailDriver;
  private readonly from: string | undefined;

  constructor(driver: MailDriver, from?: string) {
    this.driver = driver;
    this.from = from;
  }

  async send(message: MailContent & MailEnvelope): Promise<{ id: string }> {
    const given = message.from?.trim();
    const from = given === undefined || given === "" ? this.from : given;
    return this.driver.send(messageFrom(message, { ...message, from }));
  }
}
