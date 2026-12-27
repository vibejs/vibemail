// oxlint-disable typescript/no-extraneous-class -- module classes are containers
import { Module, token, type DynamicModule, type Token } from "@usevibejs/server";
import { MAIL_INVALID_CONFIG, MailError } from "./errors.ts";
import { Mailer } from "./mailer.ts";
import type { MailDriver } from "./message.ts";

/** Inject this to send mail. */
export const MAILER: Token<Mailer> = token<Mailer>("MAILER");

export interface MailModuleOptions {
  readonly driver: MailDriver;
  /** Used when a message does not set `from`. */
  readonly from?: string;
}

function mailer({ driver, from }: MailModuleOptions): Mailer {
  if (typeof driver.send !== "function") {
    throw new MailError(MAIL_INVALID_CONFIG, "A mail driver with send() is required.");
  }
  return new Mailer(driver, from);
}

/** Provides `Mailer`. Import `MailModule.forRoot({ driver })`. */
@Module({})
export class MailModule {
  static readonly requiresForRoot = true;

  /** A function runs when the server starts, so it can read the environment and `inject()`. */
  static forRoot(options: MailModuleOptions | (() => MailModuleOptions)): DynamicModule {
    return {
      module: MailModule,
      global: true,
      providers: [
        {
          provide: MAILER,
          useFactory: () => mailer(typeof options === "function" ? options() : options),
        },
      ],
      exports: [MAILER],
    };
  }
}
