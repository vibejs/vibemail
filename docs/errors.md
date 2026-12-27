# Error codes

These codes belong to `@usevibejs/mail`. The `VIBE` series belongs to the vibe.js monorepo and is not used here.

| Code                         | Meaning                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `MAIL_UNSAFE_HTML`           | Thrown when `html` is a string. Use the `html` tag.                                |
| `MAIL_INVALID_CONFIG`        | Thrown when the driver or Resend API key is missing.                               |
| `MAIL_INVALID_MESSAGE`       | Thrown when a part is missing or a field is unknown, or a header has a line break. |
| `MAIL_SEND_FAILED`           | Thrown when Resend rejects the message, does not answer, or returns no id.         |
| `MAIL_CONSOLE_IN_PRODUCTION` | Thrown by `consoleDriver` in production, because it delivers no mail.              |
