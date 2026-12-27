# Vibe Mail

**Mail for vibe.js. Console and Resend drivers, plain templates, no queue.**

The package name is `@usevibejs/mail`.

## Install

```bash
pnpm add @usevibejs/mail @usevibejs/server
```

## Quick start

`Mailer.send` delivers through the configured driver. A template is a plain function. This package does not queue; that belongs to `@usevibejs/jobs`.

When a job or a webhook can send the same mail again, give each attempt the same `idempotencyKey`, for example `welcome/${user.id}`. Resend remembers a key for 24 hours and delivers the mail once. A send fails with `MAIL_SEND_FAILED` when Resend does not answer within ten seconds.

```ts
import { MailModule, renderTemplate } from "@usevibejs/mail";
import { consoleDriver } from "@usevibejs/mail";

const message = renderTemplate((name: string) => ({ subject: "Hello", text: name }), "Ada", {
  from: "app@example.com",
  to: "ada@example.com",
});
MailModule.forRoot({ driver: consoleDriver(), from: "app@example.com" });
```

The console driver delivers no mail, so it throws in production. `consoleDriver({ allowInProduction: true })` accepts that.

A message with another field, such as `cc`, is refused, because no driver sends it.

## Error codes

See [docs/errors.md](docs/errors.md).

## Local development

```bash
pnpm install
pnpm check
```

`pnpm check` formats, lints, typechecks, and runs tests at 100% per-file coverage.

## Releases

Releases use changesets. A maintainer runs the Release workflow from main. Do not publish by hand.

## License

MIT. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
