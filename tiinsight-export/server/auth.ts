import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request } from "express";
import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { parse as parseCookieHeader } from "cookie";
import { appSettings, type AppSettings } from "../drizzle/schema";
import { getDb } from "./db";

export const SESSION_COOKIE = "ti_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12;
const DEFAULT_USERNAME = "admin";
const DEFAULT_PASSWORD = "1234";

export function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

export function createSalt(): string {
  return randomBytes(16).toString("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

let cachedSettings: { value: AppSettings; at: number } | null = null;

/** Garante a linha de configuração com o usuário admin/1234 no primeiro acesso. */
export async function getSettings(force = false): Promise<AppSettings> {
  if (!force && cachedSettings && Date.now() - cachedSettings.at < 15_000) {
    return cachedSettings.value;
  }

  const db = await getDb();
  if (!db) throw new Error("Banco de dados indisponível.");

  const existing = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
  let settings = existing[0];

  if (!settings) {
    const salt = createSalt();
    await db
      .insert(appSettings)
      .values({
        id: 1,
        username: DEFAULT_USERNAME,
        passwordHash: hashPassword(DEFAULT_PASSWORD, salt),
        passwordSalt: salt,
        sessionSecret: randomBytes(32).toString("hex"),
        passwordVersion: 1,
      })
      .onDuplicateKeyUpdate({ set: { id: 1 } });
    const created = await db.select().from(appSettings).where(eq(appSettings.id, 1)).limit(1);
    settings = created[0];
  }

  if (!settings) throw new Error("Não foi possível inicializar as configurações.");
  cachedSettings = { value: settings, at: Date.now() };
  return settings;
}

export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

export async function verifyCredentials(
  username: string,
  password: string
): Promise<{ ok: true; settings: AppSettings } | { ok: false; reason: "user" | "password" }> {
  const settings = await getSettings(true);
  const userOk = safeEqual(settings.username.toLowerCase(), username.trim().toLowerCase());
  const passwordOk = safeEqual(
    settings.passwordHash,
    hashPassword(password, settings.passwordSalt)
  );
  if (!userOk) return { ok: false, reason: "user" };
  if (!passwordOk) return { ok: false, reason: "password" };
  return { ok: true, settings };
}

export async function createSessionToken(username: string, version: number): Promise<string> {
  const settings = await getSettings();
  const secret = new TextEncoder().encode(settings.sessionSecret);
  return new SignJWT({ username, version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret);
}

export type SessionUser = { username: string };

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const settings = await getSettings();
    const secret = new TextEncoder().encode(settings.sessionSecret);
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (payload.version !== settings.passwordVersion) return null;
    if (typeof payload.username !== "string") return null;
    return { username: payload.username };
  } catch {
    return null;
  }
}

export function readSessionCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const cookies = parseCookieHeader(header);
  return cookies[SESSION_COOKIE] ?? null;
}

export function sessionCookieOptions(): CookieOptions {
  // Preview é HTTPS público dentro de um iframe de outro domínio, então o
  // cookie precisa ser SameSite=None + Secure para acompanhar as requisições.
  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: true,
    maxAge: SESSION_TTL_SECONDS * 1000,
  };
}

export function clearSessionCookieOptions(): CookieOptions {
  return { httpOnly: true, path: "/", sameSite: "none", secure: true, maxAge: -1 };
}

export function sessionTtlSeconds(): number {
  return SESSION_TTL_SECONDS;
}
