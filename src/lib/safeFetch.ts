import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/*
 * Fetching URLs that members typed in, without letting anyone point our server
 * at itself or a private network (SSRF). Used by link previews and the ship
 * card's share-image grab.
 */

function privateIp(ip: string) {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v === "::";
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export async function safeUrl(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !["80", "443"].includes(u.port)) return null;
  const host = u.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  return u;
}

/**
 * Download a public https/http URL, following up to 4 redirects (each one
 * re-checked), and give up past `max` bytes or after 6 seconds.
 */
export async function fetchBytes(start: URL, max: number, accept: string): Promise<{ buf: Uint8Array; type: string } | "too_large" | null> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": "GoneShippingBot/1.0 (+link previews)", accept },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        const next = await safeUrl(new URL(res.headers.get("location")!, url).toString());
        if (!next) return null;
        url = next;
        continue;
      }
      if (!res.ok || !res.body) return null;
      if (Number(res.headers.get("content-length") || 0) > max) return "too_large";
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > max) {
          reader.cancel().catch(() => {});
          return "too_large";
        }
        chunks.push(value);
      }
      const buf = new Uint8Array(size);
      let o = 0;
      for (const c of chunks) {
        buf.set(c, o);
        o += c.byteLength;
      }
      return { buf, type: res.headers.get("content-type") || "" };
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}

/**
 * Text from a public URL (HTML pages, RSS/Atom feeds), same SSRF checks and
 * redirect rules as fetchBytes. Big pages are cut at `maxBytes` instead of
 * failing: the bits we read (a <head>, the first feed items) come first.
 */
export async function fetchText(start: URL, maxBytes: number, accept: string): Promise<{ text: string; type: string; url: URL } | null> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(url, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: { "user-agent": "GoneShippingBot/1.0 (+profile feeds)", accept, "accept-language": "en-US,en;q=0.8" },
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        const next = await safeUrl(new URL(res.headers.get("location")!, url).toString());
        if (!next) return null;
        url = next;
        continue;
      }
      if (!res.ok || !res.body) return null;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let text = "";
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        text += dec.decode(value, { stream: true });
        if (size >= maxBytes) {
          reader.cancel().catch(() => {});
          break;
        }
      }
      return { text, type: res.headers.get("content-type") || "", url };
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }
  return null;
}
