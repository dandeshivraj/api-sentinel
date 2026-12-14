import { isIP } from "node:net";
import { networkInterfaces } from "node:os";
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  hkdfSync,
} from "node:crypto";
const key = () =>
  hkdfSync("sha256", process.env.JWT_SECRET, "", "sentinel headers", 32);
export function encrypt(headers) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(headers)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
function decrypt(secret) {
  if (!secret) return {};
  const b = Buffer.from(secret, "base64"),
    cipher = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  cipher.setAuthTag(b.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([cipher.update(b.subarray(28)), cipher.final()]).toString(),
  );
}
// Also exclude operator-defined public ranges and addresses assigned to this host.
const excluded = (process.env.PROBE_DENY_CIDRS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((cidr) => ipaddr.parseCIDR(cidr));
const localAddresses = new Set(
  Object.values(networkInterfaces())
    .flat()
    .map((n) => ipaddr.parse(n.address).toString()),
);
export function external(address) {
  if (!isIP(address) || address.includes("%")) return false;
  const ip = ipaddr.parse(address);
  if (
    localAddresses.has(ip.toString()) ||
    excluded.some(
      ([net, bits]) => ip.kind() === net.kind() && ip.match(net, bits),
    )
  )
    return false;
  if (ip.range() !== "unicast") return false;
  if (ip.kind() === "ipv4") return address !== "168.63.129.16";
  return (
    ip.match(ipaddr.parse("2000::"), 3) &&
    !["2001::/23", "2002::/16", "3fff::/20"].some((c) =>
      ip.match(...ipaddr.parseCIDR(c)),
    )
  );
}
export async function destination(raw, resolve = lookup) {
  if (!/^https?:\/\//i.test(raw) || /[\s\\\x00-\x1f\x7f]/.test(raw))
    throw Error("blocked");
  const url = new URL(raw),
    host = url.hostname.replace(/^\[|\]$/g, "");
  // URLs appear in private endpoint views. Keep common credentials in encrypted headers.
  const credentialKeys = new Set([
    "accesskey",
    "accesskeyid",
    "key",
    "apikey",
    "xapikey",
    "token",
    "accesstoken",
    "refreshtoken",
    "idtoken",
    "authtoken",
    "authorization",
    "password",
    "passwd",
    "secret",
    "clientsecret",
    "signature",
    "xamzsignature",
    "sig",
  ]);
  for (const key of url.searchParams.keys()) {
    if (credentialKeys.has(key.toLowerCase().replace(/[-_.]/g, "")))
      throw Error("blocked");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.port ||
    url.username ||
    url.password ||
    url.hash ||
    (!host.includes(".") && !host.includes(":")) ||
    (!isIP(host) &&
      (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}\.?$/i.test(
        host,
      ) ||
        host.length > 254)) ||
    /(^|\.)(localhost|local|internal|home|lan|home\.arpa|onion|invalid)\.?$/i.test(
      host,
    ) ||
    (process.env.ORIGIN &&
      host.replace(/\.$/, "") ===
        new URL(process.env.ORIGIN).hostname.replace(/\.$/, ""))
  )
    throw Error("blocked");
  const family = isIP(host);
  const records = family
    ? [{ address: host, family }]
    : await resolve(host.endsWith(".") ? host : host + ".", {
        all: true,
        verbatim: true,
      });
  if (
    !records.length ||
    !records.every((r) => isIP(r.address) === r.family && external(r.address))
  )
    throw Error("blocked");
  return { url, record: records[0] };
}
export async function bounded(promise, ms, onTimeout = () => {}) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(Error("timeout"));
          onTimeout();
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
function send({ url, record }, e, signal) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const headers = decrypt(e.secret);
    if (url.protocol !== "https:" && Object.keys(headers).length)
      throw Error("blocked");
    const request = transport.request(
      url,
      {
        method: e.method,
        headers,
        rejectUnauthorized: true,
        maxHeaderSize: 16384,
        signal,
        agent: false,
        family: record.family,
        lookup: (_host, _opts, cb) => cb(null, record.address, record.family),
      },
      (response) => {
        resolve(response.statusCode);
        response.destroy();
      },
    );
    request.on("error", reject);
    request.on("upgrade", (_response, socket) => {
      socket.destroy();
      reject(Error("blocked"));
    });
    request.end();
  });
}
export async function probe(e, resolve = lookup, request = send) {
  const start = performance.now(),
    controller = new AbortController();
  let code = null,
    error = null;
  try {
    code = await bounded(
      (async () => {
        const target = await destination(e.url, resolve);
        controller.signal.throwIfAborted();
        return request(target, e, controller.signal);
      })(),
      e.timeout * 1000,
      () => controller.abort(),
    );
    if (!e.expected.includes(code)) error = "unexpected status";
  } catch (err) {
    error = ["timeout", "blocked"].includes(err.message)
      ? err.message
      : "connection";
  }
  const ms = Math.round((performance.now() - start) * 10) / 10;
  return { code, error, ok: !error, ms, duration: ms, at: new Date() };
}
