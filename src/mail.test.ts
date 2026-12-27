import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { JsonLogger, Module } from "@usevibejs/server";
import { VibeFactory, inject } from "@usevibejs/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleDriver } from "./console.ts";
import {
  MAIL_CONSOLE_IN_PRODUCTION,
  MAIL_INVALID_CONFIG,
  MAIL_INVALID_MESSAGE,
  MAIL_SEND_FAILED,
  MAIL_UNSAFE_HTML,
  MailError,
} from "./errors.ts";
import { html, trustHtml } from "./html.ts";
import { Mailer } from "./mailer.ts";
import { MAILER, MailModule, type MailModuleOptions } from "./module.ts";
import { renderTemplate, validateMessage, type MailDriver, type MailMessage } from "./message.ts";
import { resendDriver } from "./resend.ts";
import { messageFrom } from "./index.ts";

const welcome = (name: string) => ({
  subject: `Hello ${name}`,
  text: `Hi ${name}`,
});

const sample = {
  from: "app@example.com",
  to: ["a@example.com"],
  subject: "Hello",
  text: "Hi",
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("templates", () => {
  it("calls a plain function and accepts one recipient or many", () => {
    expect(
      renderTemplate(welcome, "Ada", {
        from: "app@example.com",
        to: "ada@example.com",
        replyTo: " ops@example.com ",
      }),
    ).toMatchObject({
      from: "app@example.com",
      to: ["ada@example.com"],
      replyTo: "ops@example.com",
      subject: "Hello Ada",
      text: "Hi Ada",
    });
    expect(
      messageFrom(
        { subject: "S", html: html`<b>Hi</b>` },
        { from: "app@example.com", to: ["a@example.com"] },
      ).html,
    ).toBe("<b>Hi</b>");
  });

  it("rejects an incomplete message", () => {
    expect(() => validateMessage({ ...sample, from: "  " })).toThrow(
      expect.objectContaining({ code: MAIL_INVALID_MESSAGE }),
    );
    expect(() => validateMessage({ ...sample, to: ["  "] })).toThrow(/recipient/);
    expect(() => validateMessage({ ...sample, subject: " " })).toThrow(/subject/);
    expect(() => validateMessage({ from: sample.from, to: sample.to, subject: "Hello" })).toThrow(
      /text or html/,
    );
    expect(() => validateMessage({ ...sample, text: "  ", html: " " })).toThrow(/text or html/);
    expect(validateMessage({ ...sample, replyTo: "  " }).replyTo).toBeUndefined();
    expect(String(new MailError(MAIL_INVALID_MESSAGE, "bad"))).toBe(
      "MailError: [MAIL_INVALID_MESSAGE] bad",
    );
  });

  it("refuses an empty recipient next to a valid one", () => {
    expect(() => validateMessage({ ...sample, to: ["a@example.com", ""] })).toThrow(
      expect.objectContaining({ code: MAIL_INVALID_MESSAGE }),
    );
  });

  it("refuses a field that it would drop", async () => {
    const send = vi.fn<MailDriver["send"]>();
    const refused = expect.objectContaining({ code: MAIL_INVALID_MESSAGE });
    const message = { ...sample, cc: "boss@example.com" };
    await expect(new Mailer({ send }).send(message)).rejects.toEqual(refused);
    expect(() => renderTemplate(welcome, "Ada", message)).toThrow(/"cc"/);
    const template = (name: string) => ({ ...welcome(name), attachments: [] });
    expect(() => renderTemplate(template, "Ada", sample)).toThrow(/"attachments"/);
    expect(send).not.toHaveBeenCalled();
    const without = { ...message, cc: undefined };
    expect(renderTemplate(welcome, "Ada", without).to).toEqual(sample.to);
  });

  it("rejects line breaks in headers and keeps bodies as written", () => {
    const injected = "Hello\r\nBcc: victim@example.com";
    for (const bad of [
      { subject: injected },
      { from: "app@example.com\n" },
      { to: ["a@example.com\rBcc: x@example.com"] },
      { replyTo: "r@example.com\nX: y" },
      { idempotencyKey: "welcome/1\nX: y" },
    ]) {
      expect(() => validateMessage({ ...sample, ...bad })).toThrow(/line breaks/);
    }
    const kept = validateMessage({ ...sample, text: "  Hi\n", html: "<p>Hi</p>\n" });
    expect(kept.text).toBe("  Hi\n");
    expect(kept.html).toBe("<p>Hi</p>\n");
  });
});

describe("html", () => {
  const envelope = { from: "app@example.com", to: "ada@example.com" };

  it("escapes every value of a template", () => {
    const template = (name: string) => ({
      subject: "Hello",
      html: html`<p title="${name}">Hello ${name}</p>`,
    });
    const name = `<a href='https://evil.example'>Win & "win"</a>`;
    const escaped =
      "&#60;a href=&#39;https://evil.example&#39;&#62;Win &#38; &#34;win&#34;&#60;/a&#62;";
    expect(renderTemplate(template, name, envelope).html).toBe(
      `<p title="${escaped}">Hello ${escaped}</p>`,
    );
  });

  it("keeps the result of html and trustHtml, alone or in a list", () => {
    const items = ["<1>", 2].map((item) => html`<li>${item}</li>`);
    const signature = trustHtml("<b>The team</b>");
    expect(messageFrom({ subject: "S", html: html`${items}${signature}` }, envelope).html).toBe(
      "<li>&#60;1&#62;</li><li>2</li><b>The team</b>",
    );
  });

  it("refuses a plain string", async () => {
    const plain = { subject: "S", html: "<p>Hello</p>" };
    const refused = expect.objectContaining({ code: MAIL_UNSAFE_HTML });
    // @ts-expect-error -- a string does not compile
    expect(() => messageFrom(plain, envelope)).toThrow(refused);
    // @ts-expect-error -- a string does not compile
    expect(() => renderTemplate(() => plain, undefined, envelope)).toThrow(refused);
    const send = vi.fn<MailDriver["send"]>();
    // @ts-expect-error -- a string does not compile
    await expect(new Mailer({ send }).send({ ...envelope, ...plain })).rejects.toEqual(refused);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("consoleDriver", () => {
  it("logs the message", async () => {
    const log = vi.fn<(line: string) => void>();
    await consoleDriver({ log }).send(sample);
    expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("a@example.com"));
  });

  it("throws in production unless it is allowed there", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => consoleDriver()).toThrow(
      expect.objectContaining({ code: MAIL_CONSOLE_IN_PRODUCTION }),
    );
    const log = vi.spyOn(console, "log").mockReturnValue();
    const sent = await consoleDriver({ allowInProduction: true }).send(sample);
    expect(sent.id).toEqual(expect.any(String));
    expect(log).toHaveBeenCalledOnce();
  });
});

function callsOf(mock: { mock: { calls: readonly unknown[] } }): readonly unknown[][] {
  return mock.mock.calls as readonly unknown[][];
}

describe("resendDriver", () => {
  it("posts the message and reads the id", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(async () => Response.json({ id: "em_1" }));
    const driver = resendDriver({
      apiKey: "re_test",
      fetch: fetchImpl,
      baseUrl: "https://mail.test",
    });
    expect(await driver.send({ ...sample, html: "Hi there", replyTo: "ops@example.com" })).toEqual({
      id: "em_1",
    });
    const first = callsOf(fetchImpl)[0] ?? [];
    expect(first[0]).toBe("https://mail.test/emails");
    const init = first[1] as RequestInit;
    expect(init.headers).toMatchObject({ authorization: "Bearer re_test" });
    expect(JSON.parse(String(init.body))).toMatchObject({
      html: "Hi there",
      reply_to: "ops@example.com",
      text: "Hi",
    });
    fetchImpl.mockResolvedValueOnce(Response.json({ id: "em_2" }));
    expect(await driver.send({ ...sample, text: undefined, html: "Only" })).toEqual({ id: "em_2" });
  });

  it("uses the default endpoint and rejects a bad response", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(async () =>
      Response.json({ id: "em_default" }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const driver = resendDriver({ apiKey: "re_test" });
    expect(await driver.send(sample)).toEqual({ id: "em_default" });
    expect(String(callsOf(fetchImpl)[0]?.[0])).toBe("https://api.resend.com/emails");
    fetchImpl.mockResolvedValueOnce(new Response("no", { status: 422 }));
    await expect(driver.send(sample)).rejects.toMatchObject({ code: MAIL_SEND_FAILED });
    for (const body of [null, "nope", { id: 1 }, { id: "" }, {}]) {
      fetchImpl.mockResolvedValueOnce(Response.json(body));
      await expect(driver.send(sample)).rejects.toMatchObject({ code: MAIL_SEND_FAILED });
    }
    expect(() => resendDriver({ apiKey: "  " })).toThrow(
      expect.objectContaining({ code: MAIL_INVALID_CONFIG }),
    );
  });
});

describe("a retried send", () => {
  it("passes the idempotency key of the caller to Resend", async () => {
    const fetchImpl = vi.fn<() => Promise<Response>>(async () => Response.json({ id: "em_1" }));
    const mailer = new Mailer(resendDriver({ apiKey: "re_test", fetch: fetchImpl }));
    await mailer.send({ ...sample, idempotencyKey: "welcome/1" });
    await mailer.send(sample);
    const headers = callsOf(fetchImpl).map(([, init]) => (init as RequestInit).headers);
    expect(headers[0]).toHaveProperty("idempotency-key", "welcome/1");
    expect(headers[1]).not.toHaveProperty("idempotency-key");
  });

  it("fails when Resend does not answer in time", async () => {
    // Under "/half" the answer starts and never ends.
    const server = createServer((request, response) => {
      if (request.url?.startsWith("/half")) response.write("{");
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const limit = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(50));
    for (const path of ["/none", "/half"]) {
      const driver = resendDriver({ apiKey: "re_test", baseUrl: `${origin}${path}` });
      await expect(driver.send(sample)).rejects.toMatchObject({
        code: MAIL_SEND_FAILED,
        cause: expect.objectContaining({ name: "TimeoutError" }),
      });
    }
    expect(limit).toHaveBeenCalledWith(10_000);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
});

describe("Mailer", () => {
  it("fills from, renders, and sends through the module", async () => {
    const sent: MailMessage[] = [];
    const driver: MailDriver = {
      async send(message) {
        sent.push(message);
        return { id: "local-1" };
      },
    };
    const bare = new Mailer(driver);
    await expect(
      bare.send({ to: "ada@example.com", subject: "Hello", text: "Hi" }),
    ).rejects.toMatchObject({
      code: MAIL_INVALID_MESSAGE,
    });
    const mailer = new Mailer(driver, "app@example.com");
    expect(await mailer.send({ to: "ada@example.com", subject: "Hello", text: "Hi" })).toEqual({
      id: "local-1",
    });
    expect(sent[0]).toMatchObject({ from: "app@example.com", to: ["ada@example.com"] });
    await expect(
      mailer.send({ to: "ada@example.com", from: "  ", subject: "Hello" }),
    ).rejects.toMatchObject({
      code: MAIL_INVALID_MESSAGE,
    });
    expect(
      await mailer.send({
        to: ["ada@example.com"],
        from: "other@example.com",
        subject: "Hello",
        html: html`Hi`,
      }),
    ).toEqual({ id: "local-1" });
    expect(sent[1]?.from).toBe("other@example.com");

    @Module({ imports: [MailModule.forRoot({ driver, from: "app@example.com" })] })
    class AppModule {}
    const app = await VibeFactory.create(AppModule, {
      logger: new JsonLogger({ level: "silent" }),
    });
    expect(
      await app.get(MAILER).send({ to: "a@example.com", subject: "Hello", text: "Hi" }),
    ).toEqual({
      id: "local-1",
    });
    await app.close();
  });

  it("builds the options of a function when the server starts", async () => {
    class Config {
      readonly from = "config@example.com";
    }
    @Module({ providers: [Config], exports: [Config], global: true })
    class ConfigModule {}
    const send = vi.fn<MailDriver["send"]>().mockResolvedValue({ id: "local-1" });
    const options = vi.fn<() => MailModuleOptions>(() => ({
      driver: { send },
      from: inject(Config).from,
    }));
    @Module({ imports: [ConfigModule, MailModule.forRoot(options)] })
    class AppModule {}
    expect(options).not.toHaveBeenCalled();
    const app = await VibeFactory.create(AppModule, {
      logger: new JsonLogger({ level: "silent" }),
    });
    await app.get(MAILER).send({ to: "a@example.com", subject: "Hello", text: "Hi" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from: "config@example.com" }));
    await app.close();
  });

  it("does not start when forRoot() is missing", async () => {
    @Module({ imports: [MailModule] })
    class AppModule {}
    await expect(
      VibeFactory.create(AppModule, { logger: new JsonLogger({ level: "silent" }) }),
    ).rejects.toMatchObject({ code: expect.stringMatching(/9311$/) });
  });

  it("does not start without a driver", async () => {
    @Module({
      imports: [MailModule.forRoot({ driver: {} as MailDriver })],
    })
    class AppModule {}
    await expect(
      VibeFactory.create(AppModule, { logger: new JsonLogger({ level: "silent" }) }),
    ).rejects.toMatchObject({ cause: expect.objectContaining({ code: MAIL_INVALID_CONFIG }) });
  });
});
