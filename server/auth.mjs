import crypto from "node:crypto";
import { promisify } from "node:util";
import { parseCookies, sessionCookie } from "./http.mjs";

const scrypt = promisify(crypto.scrypt);
export const SESSION_COOKIE = "flora_cms";

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 32 };

export async function hashPassword(password, salt = crypto.randomBytes(16)) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("密码至少需要 8 个字符。");
  }
  const derived = await scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("hex"), derived.toString("hex")].join("$");
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, N, r, p, saltHex, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  let derived;
  try {
    derived = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
      maxmem: 128 * 1024 * 1024,
    });
  } catch {
    return false;
  }
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function sign(secret, value) {
  return crypto.createHmac("sha256", secret).update(value).digest("hex");
}

export function createSessionToken(secret, ttlSeconds) {
  const expires = Date.now() + ttlSeconds * 1000;
  const value = `${expires}.${crypto.randomUUID()}`;
  return `${value}.${sign(secret, value)}`;
}

export function verifySessionToken(secret, token) {
  if (typeof token !== "string") return null;
  const match = /^(\d{13})\.([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(token);
  if (!match) return null;
  const value = `${match[1]}.${match[2]}`;
  const expected = sign(secret, value);
  const actual = match[3];
  if (expected.length !== actual.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual))) return null;
  if (Number(match[1]) < Date.now()) return null;
  return { expires: Number(match[1]) };
}

export function readSession(req, config) {
  const cookies = parseCookies(req);
  return verifySessionToken(config.sessionSecret, cookies[SESSION_COOKIE]);
}

export function issueSessionCookie(config, token) {
  return sessionCookie(SESSION_COOKIE, token, {
    maxAge: config.sessionTtlSeconds,
    secure: config.cookieSecure,
  });
}

export function clearSessionCookie(config) {
  return sessionCookie(SESSION_COOKIE, "", { maxAge: 0, secure: config.cookieSecure });
}

export function previewToken(secret, contentId, ttlMs = 30 * 60 * 1000) {
  const expires = Date.now() + ttlMs;
  const value = `${contentId}.${expires}`;
  return `${expires}.${sign(secret, "preview:" + value)}`;
}

export function verifyPreviewToken(secret, contentId, token) {
  const match = /^(\d{13})\.([0-9a-f]{64})$/.exec(String(token || ""));
  if (!match) return false;
  if (Number(match[1]) < Date.now()) return false;
  const expected = sign(secret, "preview:" + contentId + "." + match[1]);
  return expected.length === match[2].length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(match[2]));
}
