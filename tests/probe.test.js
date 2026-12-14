import { randomBytes } from "node:crypto";
import { vi } from "vitest";
import { encrypt } from "../server/probe.js";
import https from "node:https";
import { EventEmitter } from "node:events";
import { test, expect } from "vitest";
import { probe, destination, external } from "../server/probe.js";
const dns = async () => [{ address: "93.184.216.34", family: 4 }];
const e = { url: "https://example.org", timeout: 0.02, expected: [200] };
test("blocks nonpublic addresses and mixed DNS", async () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.1.1",
    "172.16.0.1",
    "192.168.1.2",
    "169.254.169.254",
    "168.63.129.16",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "fe80::1",
    "64:ff9b::a00:1",
  ])
    expect(external(ip), ip).toBe(false);
  for (const url of [
    "http://localhost",
    "http://2130706433",
    "http://[::1]",
    "file:///etc",
    "https://user@example.org",
  ])
    await expect(destination(url)).rejects.toThrow();
  await expect(
    destination(e.url, async () => [...(await dns()), { address: "10.0.0.1" }]),
  ).rejects.toThrow();
});
test("classifies status, redirect, network and timeout", async () => {
  expect((await probe(e, dns, () => 200)).ok).toBe(true);
  expect((await probe(e, dns, () => 302)).error).toBe("unexpected status");
  expect(
    (
      await probe(e, dns, () => {
        throw Error();
      })
    ).error,
  ).toBe("connection");
  const slow = await probe(e, dns, () => new Promise(() => {}));
  expect(slow.error).toBe("timeout");
  expect(slow.ms).toBeGreaterThan(15);
});

test("pins the approved address, sends encrypted headers and stops on redirect", async () => {
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  const request = vi
    .spyOn(https, "request")
    .mockImplementation((url, options, cb) => {
      const stream = new EventEmitter();
      stream.end = () => cb({ statusCode: 302, destroy: vi.fn() });
      return stream;
    });
  try {
    const secret = encrypt({ Authorization: "Bearer dummy" });
    expect(secret).not.toContain("dummy");
    const result = await probe({ ...e, secret }, dns);
    expect(result.code).toBe(302);
    expect(request).toHaveBeenCalledTimes(1);
    const options = request.mock.calls[0][1];
    expect(options.headers.Authorization).toBe("Bearer dummy");
    const callback = vi.fn();
    options.lookup("example.org", {}, callback);
    expect(callback).toHaveBeenCalledWith(null, "93.184.216.34", 4);
  } finally {
    request.mockRestore();
  }
});
test("blocks a private address after DNS changes", async () => {
  const transport = vi.fn();
  await destination(e.url, dns);
  const result = await probe(
    e,
    async () => [{ address: "192.168.1.1", family: 4 }],
    transport,
  );
  expect(result.error).toBe("blocked");
  expect(transport).not.toHaveBeenCalled();
});
test("literal targets do not use DNS, while names are resolved as absolute and checked for valid address families", async () => {
  const resolve = vi.fn(dns);
  await destination("https://93.184.216.34", resolve);
  expect(resolve).not.toHaveBeenCalled();
  await destination("https://example.org", resolve);
  expect(resolve).toHaveBeenCalledWith("example.org.", {
    all: true,
    verbatim: true,
  });
  await expect(
    destination(e.url, async () => [{ address: "93.184.216.34", family: 6 }]),
  ).rejects.toThrow("blocked");
  for (const raw of [
    "https://app.internal",
    "https://intranet.",
    "https://example.org:8888",
    "https://service.home.arpa",
    "https://host.invalid",
  ]) {
    await expect(destination(raw, resolve)).rejects.toThrow();
  }
});
test("expired DNS work never starts a transport", async () => {
  const transport = vi.fn();
  const gate = Promise.withResolvers();
  const result = await probe(e, () => gate.promise, transport);
  gate.resolve(await dns());
  await new Promise((resolve) => setImmediate(resolve));
  expect(result.error).toBe("timeout");
  expect(transport).not.toHaveBeenCalled();
});
