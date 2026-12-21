import { CRAFTUI_ORIGIN } from "@/constants/site";

import { exchangeHandoff, fetchAccess } from "./craftui";

// Sign-in for /dashboard: craftUI admins only (ADMIN_EMAILS on craftUI,
// the same list as its admin panel). The browser goes through craftUI's
// usual sign-in (/mcp/connect, the same handoff as buyer sign-in), comes
// back with a one-time code, and this server asks craftUI whether that
// user is an admin. Sessions live in KV (OAUTH_KV, `dash:` keys), so no new
// secret is needed; the cookie holds only a random session ID.
//
//   GET  /dashboard/signin    → craftUI /mcp/connect
//   GET  /dashboard/callback  ← code (or ?error=no_plan) → session
//   POST /dashboard/signout   → session deleted
//
// The dashboard's pages call readDashboardSession() and show the sign-in
// screen without a valid session.

const SESSION_SECONDS = 12 * 60 * 60;
const STATE_SECONDS = 10 * 60;
const SESSION_COOKIE = "__Host-craftui-dash";
const STATE_COOKIE = "__Host-craftui-dash-state";

export interface DashboardSession {
  name: string;
  userId: string;
}

type AuthEnv = Env & { CRAFTUI_SIGNIN_URL?: string };

const sessionKey = (id: string) => `dash:${id}`;
const stateKey = (id: string) => `dash-state:${id}`;
const validId = (id: string | null | undefined): id is string =>
  Boolean(id && /^[\w-]{20,64}$/.test(id));

export const cookieFrom = (header: string | null, name: string) =>
  header
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1] ?? null;

const cookie = (name: string, value: string, maxAge: number) =>
  `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ "Cache-Control": "no-store", Location: location });
  for (const value of cookies) {
    headers.append("Set-Cookie", value);
  }
  return new Response(null, { headers, status: 303 });
};

const problem = (reason: "expired" | "failed" | "not_admin") =>
  `/dashboard?problem=${reason}`;

/** The signed-in admin, from the session cookie, or null. */
export const readDashboardSession = async (
  kv: KVNamespace,
  cookieHeader: string | null
) => {
  const id = cookieFrom(cookieHeader, SESSION_COOKIE);
  return validId(id)
    ? kv.get<DashboardSession>(sessionKey(id), "json")
    : null;
};

const signIn = async (request: Request, env: AuthEnv) => {
  const state = crypto.randomUUID();
  await env.OAUTH_KV.put(stateKey(state), "1", { expirationTtl: STATE_SECONDS });
  const origin = new URL(request.url).origin;
  const connect = new URL("/mcp/connect", env.CRAFTUI_SIGNIN_URL || CRAFTUI_ORIGIN);
  connect.searchParams.set("callback", `${origin}/dashboard/callback`);
  connect.searchParams.set("state", state);
  return redirect(connect.toString(), [
    cookie(STATE_COOKIE, state, STATE_SECONDS),
  ]);
};

const callback = async (request: Request, env: AuthEnv) => {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const clearState = cookie(STATE_COOKIE, "", 0);
  // The code must come back to the browser that started, within 10 minutes.
  if (
    !validId(state) ||
    cookieFrom(request.headers.get("cookie"), STATE_COOKIE) !== state ||
    !(await env.OAUTH_KV.get(stateKey(state)))
  ) {
    return redirect(problem("expired"), [clearState]);
  }
  await env.OAUTH_KV.delete(stateKey(state));
  // craftUI lets only buyers and admins through; "no plan" means neither.
  if (url.searchParams.get("error") === "no_plan") {
    return redirect(problem("not_admin"), [clearState]);
  }
  const code = url.searchParams.get("code");
  const answer = code
    ? await exchangeHandoff({
        callback: `${url.origin}/dashboard/callback`,
        code,
        state,
      }).catch(() => null)
    : null;
  if (!answer?.ok) {
    return redirect(problem("failed"), [clearState]);
  }
  const { user } = answer.result;
  const access = await fetchAccess(user.id).catch(() => null);
  if (!access?.isAdmin) {
    return redirect(problem("not_admin"), [clearState]);
  }
  const id = crypto.randomUUID();
  const session: DashboardSession = {
    name: access.name || user.name || "craftUI admin",
    userId: user.id,
  };
  await env.OAUTH_KV.put(sessionKey(id), JSON.stringify(session), {
    expirationTtl: SESSION_SECONDS,
  });
  return redirect("/dashboard", [
    clearState,
    cookie(SESSION_COOKIE, id, SESSION_SECONDS),
  ]);
};

const signOut = async (request: Request, env: AuthEnv) => {
  const id = cookieFrom(request.headers.get("cookie"), SESSION_COOKIE);
  if (validId(id)) {
    await env.OAUTH_KV.delete(sessionKey(id));
  }
  return redirect("/dashboard", [cookie(SESSION_COOKIE, "", 0)]);
};

/** The dashboard's sign-in routes, or null for everything else. */
export const dashboardAuthRoute = (request: Request, env: AuthEnv) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/dashboard/signin" && request.method === "GET") {
    return signIn(request, env);
  }
  if (pathname === "/dashboard/callback" && request.method === "GET") {
    return callback(request, env);
  }
  if (pathname === "/dashboard/signout" && request.method === "POST") {
    return signOut(request, env);
  }
  return null;
};
