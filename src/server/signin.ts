import type {
  AuthRequest,
  OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";

import { CRAFTUI_ORIGIN } from "@/constants/site";

import { exchangeHandoff } from "./craftui";

// Buyer sign-in for the editor (OAuth, craftUI-Pro at /mcp/pro). The editor opens
// /authorize; the user sees which app is asking and where it sends them
// back (the consent page, /connect/<id>), then signs in on craftUI exactly
// as on the site (magic link, pay-first). craftUI sends a one-time code back
// to /auth/callback, which this server trades over the service binding for
// the user; then the editor gets its token.
//
// Guards:
// - The consent page always shows the app's name and where it returns to,
//   so a link to /authorize can't quietly sign someone in to another app.
// - Continue is a POST from that page, and every step checks a cookie set
//   at /authorize (SameSite=Lax, HttpOnly), so another site can't push a
//   browser through the steps, and a code can't land in another browser.
// - craftUI decides who may sign in (buyers and admins) and signs the code;
//   this server never sees a password or a session.

const PENDING_SECONDS = 15 * 60;
const COOKIE = "__Host-craftui-signin";

export interface BuyerProps {
  name: string;
  userId: string;
}

interface Pending {
  clientName: string;
  oauth: AuthRequest;
  redirectHost: string;
}

type SignInEnv = Env & {
  CRAFTUI_SIGNIN_URL?: string;
  OAUTH_PROVIDER: OAuthHelpers;
};

const key = (id: string) => `signin:${id}`;

export const readPending = async (kv: KVNamespace, id: string) =>
  /^[\w-]{20,64}$/.test(id) ? kv.get<Pending>(key(id), "json") : null;

const cookieOf = (request: Request) =>
  request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim().split("="))
    .find(([name]) => name === COOKIE)?.[1] ?? null;

const setCookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

const redirect = (location: string, headers: Record<string, string> = {}) =>
  new Response(null, {
    headers: { "Cache-Control": "no-store", Location: location, ...headers },
    status: 303,
  });

const page = (id: string, error?: string) =>
  `/connect/${id}${error ? `?error=${error}` : ""}`;

/** GET /authorize: check the editor's request, then show the consent page. */
const authorize = async (request: Request, env: SignInEnv) => {
  let oauth: AuthRequest;
  try {
    oauth = await env.OAUTH_PROVIDER.parseAuthRequest(request);
  } catch (error) {
    return new Response(
      `This sign-in link isn't valid: ${error instanceof Error ? error.message : "unknown error"}. Start again from your editor.`,
      { status: 400 }
    );
  }
  const client = await env.OAUTH_PROVIDER.lookupClient(oauth.clientId);
  if (!client) {
    return new Response("Unknown app. Start again from your editor.", {
      status: 400,
    });
  }
  const id = crypto.randomUUID();
  const pending: Pending = {
    clientName: client.clientName?.slice(0, 80) || "An app",
    oauth,
    redirectHost: new URL(oauth.redirectUri).host,
  };
  await env.OAUTH_KV.put(key(id), JSON.stringify(pending), {
    expirationTtl: PENDING_SECONDS,
  });
  return redirect(page(id), { "Set-Cookie": setCookie(id, PENDING_SECONDS) });
};

/** POST /authorize/continue: on to craftUI to sign in. */
const continueToCraftui = async (request: Request, env: SignInEnv) => {
  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  if (!id || cookieOf(request) !== id || !(await readPending(env.OAUTH_KV, id))) {
    return redirect(page(id || "expired", "expired"));
  }
  const origin = new URL(request.url).origin;
  const connect = new URL("/mcp/connect", env.CRAFTUI_SIGNIN_URL || CRAFTUI_ORIGIN);
  connect.searchParams.set("callback", `${origin}/auth/callback`);
  connect.searchParams.set("state", id);
  return redirect(connect.toString());
};

/** POST /authorize/cancel: back to the editor, which hears "denied". */
const cancel = async (request: Request, env: SignInEnv) => {
  const form = await request.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const pending =
    id && cookieOf(request) === id ? await readPending(env.OAUTH_KV, id) : null;
  if (!pending) {
    return redirect(page(id || "expired", "expired"));
  }
  await env.OAUTH_KV.delete(key(id));
  const back = new URL(pending.oauth.redirectUri);
  back.searchParams.set("error", "access_denied");
  if (pending.oauth.state) {
    back.searchParams.set("state", pending.oauth.state);
  }
  return redirect(back.toString(), { "Set-Cookie": setCookie("", 0) });
};

/** GET /auth/callback: craftUI's answer; finish the editor's sign-in. */
const callback = async (request: Request, env: SignInEnv) => {
  const url = new URL(request.url);
  const id = url.searchParams.get("state") ?? "";
  const pending = cookieOf(request) === id ? await readPending(env.OAUTH_KV, id) : null;
  if (!pending) {
    return redirect(page(id || "expired", "expired"));
  }
  if (url.searchParams.get("error") === "no_plan") {
    return redirect(page(id, "no_plan"));
  }
  const code = url.searchParams.get("code");
  if (!code) {
    return redirect(page(id, "failed"));
  }
  const answer = await exchangeHandoff({
    callback: `${url.origin}/auth/callback`,
    code,
    state: id,
  }).catch(() => null);
  if (!answer?.ok) {
    return redirect(page(id, "failed"));
  }
  const { user } = answer.result;
  const props: BuyerProps = { name: user.name, userId: user.id };
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    // Never the email: grants are listed by user ID only.
    metadata: { client: pending.clientName },
    props,
    request: pending.oauth,
    scope: pending.oauth.scope,
    userId: user.id,
  });
  await env.OAUTH_KV.delete(key(id));
  return redirect(redirectTo, { "Set-Cookie": setCookie("", 0) });
};

/** The sign-in routes this module answers, or null for everything else. */
export const signInRoute = (request: Request, env: SignInEnv) => {
  const { pathname } = new URL(request.url);
  if (pathname === "/authorize" && request.method === "GET") {
    return authorize(request, env);
  }
  if (pathname === "/authorize/continue" && request.method === "POST") {
    return continueToCraftui(request, env);
  }
  if (pathname === "/authorize/cancel" && request.method === "POST") {
    return cancel(request, env);
  }
  if (pathname === "/auth/callback" && request.method === "GET") {
    return callback(request, env);
  }
  return null;
};
