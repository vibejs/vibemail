# Error codes

These codes belong to `@usevibejs/mail`. The `VIBE` codes belong to vibe.js. An error that stops the start of the app is the `cause` of the error that vibe.js prints.

## `MAIL_INVALID_CONFIG`

The mail module has no driver, or Resend has no API key. The app does not start.

- `driver` is an object with `send()`, such as `resendDriver({ apiKey })`.
- `apiKey` must not be empty. A missing environment variable often leaves the string empty.

## `MAIL_INVALID_MESSAGE`

A part of the mail is missing, a field is unknown, or a header has a line break. The mail was not sent.

- Give the mail a `subject`, a `text` or `html`, and at least one recipient. No recipient may be empty.
- Set `from` in the mail or in `MailModule.forRoot()`.
- Remove fields such as `cc` and `attachments`. No driver sends them.
- Remove line breaks from the addresses, the subject and the `idempotencyKey`.

## `MAIL_UNSAFE_HTML`

The `html` of a mail is a string, so nothing escaped the values in it. The mail was not sent.

- Build it with the `html` tag, which escapes every value.
- Pass markup that is already safe to `trustHtml()`.

## `MAIL_SEND_FAILED`

Resend did not take the mail. It rejected the mail, did not answer within ten seconds, or returned no id.

- The message names the status that Resend returned. The `cause` says why there was no answer.
- Resend may have taken a mail that got no answer. Send it again with the same `idempotencyKey`, so that it arrives once.

## `MAIL_CONSOLE_IN_PRODUCTION`

`consoleDriver()` delivers no mail. It does not start in production.

- Use a driver that delivers mail, such as `resendDriver()`.
- Set `allowInProduction: true` where nobody needs the mail, for example on a test server.
