// pnpm test:signin — buyer sign-in end to end, on this machine only.
//
// Needs both sites running locally:
//   craftUI-Pro: a build with MCP_SITE_URL=http://localhost:3100, served by
//                `vite preview --port 3001` with TEST_SITE_PASSWORD=localtest
//   CraftUIMCP:  `vite preview --port 3100`, .dev.vars pointing at the
//                same TEST database and CRAFTUI_SIGNIN_URL=http://localhost:3001
//
// Plays the editor (register, authorize with PKCE, token, MCP calls with the
// token) and the user's browser (a session made for a test user in the test
// database, deleted afterwards). Refuses to run against any database whose
// name doesn't end in _test.
//
//   pnpm test:signin <buyer user id> [<user id without a plan>]
import { createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { MongoClient, ObjectId } from "mongodb";

process.loadEnvFile(".dev.vars");
const craftuiEnv = Object.fromEntries(
  readFileSync("../craftUI-Pro/.env", "utf8")
    .split("\n")
    .map((line) => line.match(/^([A-Z_]+)=(.*)$/))
    .filter(Boolean)
    .map(([, name, value]) => [name, value.replace(/^"|"$/g, "")])
);
const SECRET = craftuiEnv.BETTER_AUTH_SECRET;
const MCP = "http://localhost:3100";
const SITE = "http://localhost:3001";
const SITE_AUTH = `Basic ${Buffer.from("craftui:localtest").toString("base64")}`;
const REDIRECT = "http://localhost:9999/callback";

const [buyerId, noPlanId] = process.argv.slice(2);
if (!buyerId) {
  console.error("Usage: pnpm test:signin <buyer user id> [<user id without a plan>]");
  process.exit(1);
}

const mongo = new MongoClient(process.env.MONGODB_URI);
await mongo.connect();
const db = mongo.db();
if (!db.databaseName.endsWith("_test")) {
  console.error(`Refusing: "${db.databaseName}" isn't a test database.`);
  process.exit(1);
}

let failed = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? `  ${detail}` : ""}`);
  if (!ok) {
    failed += 1;
  }
};

const sessions = [];
const sessionCookie = async (userId) => {
  const token = randomBytes(16).toString("hex");
  const now = new Date();
  const { insertedId } = await db.collection("session").insertOne({
    createdAt: now,
    expiresAt: new Date(+now + 600_000),
    ipAddress: "",
    token,
    updatedAt: now,
    userAgent: "signin-e2e",
    userId: new ObjectId(userId),
  });
  sessions.push(insertedId);
  const signed = encodeURIComponent(
    `${token}.${createHmac("sha256", SECRET).update(token).digest("base64")}`
  );
  return `better-auth.session_token=${signed}; __Secure-better-auth.session_token=${signed}`;
};

// A page's words as a reader sees them (React splits joined text with <!-- -->).
const visibleText = (html) =>
  html
    .replaceAll(/<script[\s\S]*?<\/script>/g, " ")
    .replaceAll(/<!-- -->/g, "")
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll(/\s+/g, " ");

const cookieFrom = (response) =>
  (response.headers.get("set-cookie") ?? "").split(";")[0];

// The editor registers itself and starts a sign-in (PKCE).
const startSignIn = async () => {
  const registered = await fetch(`${MCP}/register`, {
    body: JSON.stringify({
      client_name: "Sign-in test editor",
      grant_types: ["authorization_code", "refresh_token"],
      redirect_uris: [REDIRECT],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
    headers: { "content-type": "application/json" },
    method: "POST",
  }).then((response) => response.json());
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(8).toString("hex");
  const authorize = new URL(`${MCP}/authorize`);
  for (const [name, value] of Object.entries({
    client_id: registered.client_id,
    code_challenge: challenge,
    code_challenge_method: "S256",
    redirect_uri: REDIRECT,
    resource: `${MCP}/mcp/pro`,
    response_type: "code",
    scope: "items",
    state,
  })) {
    authorize.searchParams.set(name, value);
  }
  const response = await fetch(authorize, { redirect: "manual" });
  return {
    clientId: registered.client_id,
    consent: response.headers.get("location"),
    cookie: cookieFrom(response),
    state,
    verifier,
  };
};

// The browser: consent page → continue → craftUI → back to the MCP site.
const signIn = async (flow, session) => {
  const id = flow.consent.split("/").pop().split("?")[0];
  const continued = await fetch(`${MCP}/authorize/continue`, {
    body: new URLSearchParams({ id }),
    headers: { cookie: flow.cookie },
    method: "POST",
    redirect: "manual",
  });
  const toCraftui = continued.headers.get("location") ?? "";
  // Never follow a redirect off this machine with test cookies.
  if (!toCraftui.startsWith(`${SITE}/`)) {
    throw new Error(
      `Continue sent the browser to ${toCraftui || "nowhere"}, not the local craftUI (${SITE}). Rebuild after setting CRAFTUI_SIGNIN_URL in .dev.vars.`
    );
  }
  const atCraftui = await fetch(toCraftui, {
    headers: { authorization: SITE_AUTH, cookie: session },
    redirect: "manual",
  });
  const back = atCraftui.headers.get("location") ?? "";
  const finished = await fetch(back, {
    headers: { cookie: flow.cookie },
    redirect: "manual",
  });
  return { back, id, location: finished.headers.get("location") ?? "", toCraftui };
};

try {
  // No token: the buyer address asks for sign-in.
  const bare = await fetch(`${MCP}/mcp/pro`, {
    body: "{}",
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  check(
    "no token → 401 with sign-in metadata",
    bare.status === 401 &&
      (bare.headers.get("www-authenticate") ?? "").includes("resource_metadata"),
    `${bare.status} ${bare.headers.get("www-authenticate")?.slice(0, 80)}`
  );
  const metadata = await fetch(
    `${MCP}/.well-known/oauth-protected-resource/mcp/pro`
  ).then((response) => response.json());
  check("protected resource metadata", metadata.resource === `${MCP}/mcp/pro`, metadata.resource);

  // Consent page.
  const flow = await startSignIn();
  check("authorize → consent page + cookie", flow.consent?.startsWith("/connect/") && flow.cookie.startsWith("__Host-craftui-signin="), flow.consent);
  const consent = visibleText(await fetch(`${MCP}${flow.consent}`).then((response) => response.text()));
  check("consent page names the app", consent.includes("Sign-in test editor wants to use your craftUI plan"));

  // Guards: no cookie → refused.
  const id = flow.consent.split("/").pop();
  const noCookie = await fetch(`${MCP}/authorize/continue`, {
    body: new URLSearchParams({ id }),
    method: "POST",
    redirect: "manual",
  });
  check(
    "continue without the browser's cookie → refused",
    (noCookie.headers.get("location") ?? "").includes("error=expired")
  );

  // Cancel sends the editor "denied", with its state.
  const cancelled = await startSignIn();
  const cancelId = cancelled.consent.split("/").pop();
  const denied = await fetch(`${MCP}/authorize/cancel`, {
    body: new URLSearchParams({ id: cancelId }),
    headers: { cookie: cancelled.cookie },
    method: "POST",
    redirect: "manual",
  });
  const deniedTo = new URL(denied.headers.get("location") ?? "http://x/");
  check(
    "cancel → editor hears access_denied",
    deniedTo.origin + deniedTo.pathname === REDIRECT &&
      deniedTo.searchParams.get("error") === "access_denied" &&
      deniedTo.searchParams.get("state") === cancelled.state
  );
  const consentLocal = consent;
  check(
    "consent page says 'your editor on this computer' for localhost",
    consentLocal.includes("your editor on this computer") && !consentLocal.includes("localhost:9999")
  );

  // A buyer signs in.
  const buyer = await signIn(flow, await sessionCookie(buyerId));
  check("continue → craftUI /mcp/connect", buyer.toCraftui.startsWith(`${SITE}/mcp/connect?`));
  check("craftUI → back with a code", buyer.back.includes("/auth/callback?") && buyer.back.includes("code="));
  const redirected = new URL(buyer.location);
  check(
    "callback → editor gets its code",
    redirected.origin + redirected.pathname === REDIRECT &&
      redirected.searchParams.get("state") === flow.state,
    buyer.location.replace(/code=[^&]+/, "code=<…>")
  );

  // Replaying craftUI's code from another browser fails.
  const replay = await fetch(buyer.back, { redirect: "manual" });
  check(
    "callback replayed without the cookie → refused",
    (replay.headers.get("location") ?? "").includes("error=expired")
  );

  // The editor trades its code for tokens.
  const tokens = await fetch(`${MCP}/token`, {
    body: new URLSearchParams({
      client_id: flow.clientId,
      code: redirected.searchParams.get("code"),
      code_verifier: flow.verifier,
      grant_type: "authorization_code",
      redirect_uri: REDIRECT,
      resource: `${MCP}/mcp/pro`,
    }),
    method: "POST",
  }).then((response) => response.json());
  check("token", Boolean(tokens.access_token && tokens.refresh_token), `expires in ${tokens.expires_in}s`);

  // MCP with the token.
  const client = new Client({ name: "signin-e2e", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${MCP}/mcp/pro`), {
      requestInit: { headers: { authorization: `Bearer ${tokens.access_token}` } },
    })
  );
  const { tools } = await client.listTools();
  check("buyer tools include my_access", tools.some((tool) => tool.name === "my_access"));
  const access = await client.callTool({ arguments: {}, name: "my_access" });
  check("my_access", !access.isError, access.content[0].text.split("\n").pop());
  const paid = await client.callTool({ arguments: { item: "arc-carousel" }, name: "get_item" });
  const paidText = paid.content[0].text;
  check(
    "paid item for a buyer → code + DESIGN.md",
    paidText.includes("## Files") && paidText.includes("DESIGN.md") && !paidText.includes("Buy:"),
    `${paidText.length} chars`
  );
  await client.close();

  // The same paid item on the open address: the pitch, never the code.
  const open = new Client({ name: "signin-e2e", version: "1.0.0" });
  await open.connect(new StreamableHTTPClientTransport(new URL(`${MCP}/mcp`)));
  const pitch = await open.callTool({ arguments: { item: "arc-carousel" }, name: "get_item" });
  check(
    "same item on /mcp → pitch, no code",
    !pitch.content[0].text.includes("## Files") && pitch.content[0].text.includes("/mcp/pro")
  );
  await open.close();

  // A bad token.
  const forged = await fetch(`${MCP}/mcp/pro`, {
    body: "{}",
    headers: { authorization: "Bearer nope:nope:nope", "content-type": "application/json" },
    method: "POST",
  });
  check("forged token → 401", forged.status === 401);

  // An account without a plan is turned away by craftUI.
  if (noPlanId) {
    const second = await startSignIn();
    const noPlan = await signIn(second, await sessionCookie(noPlanId));
    check(
      "account without a plan → no_plan page",
      noPlan.back.includes("error=no_plan") && noPlan.location.includes("error=no_plan"),
      noPlan.location
    );
  }
} finally {
  if (sessions.length > 0) {
    await db.collection("session").deleteMany({ _id: { $in: sessions } });
  }
  await mongo.close();
}

console.log(failed === 0 ? "\nAll sign-in checks passed." : `\n${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
