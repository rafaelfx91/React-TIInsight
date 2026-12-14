import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { readSessionCookie, verifySessionToken, type SessionUser } from "../auth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: SessionUser | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: SessionUser | null = null;

  try {
    const token = readSessionCookie(opts.req);
    if (token) user = await verifySessionToken(token);
  } catch (error) {
    // Autenticação é opcional para procedimentos públicos.
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
