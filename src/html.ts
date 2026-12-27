/** HTML with escaped values. Only `html` and `trustHtml` make it, so a plain string is no HTML. */
export class MailHtml {
  readonly #markup: string;

  constructor(markup: string) {
    this.#markup = markup;
  }

  toString(): string {
    return this.#markup;
  }
}

export type HtmlValue = string | number | MailHtml | readonly HtmlValue[];

function escaped(value: HtmlValue): string {
  if (value instanceof MailHtml) return value.toString();
  if (Array.isArray(value)) return value.map(escaped).join("");
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * The tag for the HTML of a mail: html`<p>Hello ${name}</p>`. It escapes every value, except the
 * result of another `html`. Put values into elements and quoted attributes only.
 */
export function html(strings: TemplateStringsArray, ...values: readonly HtmlValue[]): MailHtml {
  return new MailHtml(String.raw({ raw: strings }, ...values.map(escaped)));
}

/** Takes HTML as it is. The caller vouches that it contains no text of a user without escaping. */
export function trustHtml(markup: string): MailHtml {
  return new MailHtml(markup);
}
