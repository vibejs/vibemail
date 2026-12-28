# Vibe Mail

**Mail for vibe.js. Console and Resend drivers, plain templates, no queue.**

> **Experimental.** For now this library only gets security fixes, fixes for data loss, and support for new vibe.js versions.

The package name is `@usevibejs/mail`.

## Install

> **Not on npm yet.** The first version comes with vibe.js 0.2, and the commands below work from then on.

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
// The function runs when the server starts. It can read a key from the configuration with inject().
MailModule.forRoot(() => ({ driver: consoleDriver(), from: "app@example.com" }));
```

The console driver delivers no mail, so it throws in production. `consoleDriver({ allowInProduction: true })` accepts that.

A message with another field, such as `cc`, is refused, because no driver sends it.

## HTML

`html` takes the result of the `html` tag. The tag escapes every value, so markup in the name of a user stays text:

```ts
import { html, type MailTemplate } from "@usevibejs/mail";

const welcome: MailTemplate<string> = (name) => ({
  subject: "Welcome",
  text: `Hello ${name}`,
  html: html`<p>Hello ${name}</p>`,
});
```

A value can be the result of another `html`, or a list of them. These stay as they are. Put values only into elements and quoted attributes, and check a URL before you put it into a link.

A plain string throws `MAIL_UNSAFE_HTML`. `trustHtml(markup)` takes a string that is already safe, for example the output of a template engine that escapes values.

## Error codes

See [docs/errors.md](docs/errors.md).

## Local development

```bash
pnpm install
pnpm check
```

`pnpm check` formats, lints, typechecks, and runs tests at 100% per-file coverage.

## Releases

Releases use changesets. A maintainer runs the Release workflow from main. Only the first version is published by hand, because npm accepts a trusted publisher only for a package that exists.

## License

MIT. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
