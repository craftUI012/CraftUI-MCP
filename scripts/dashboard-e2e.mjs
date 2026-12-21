// pnpm test:dashboard — the dashboard's admin sign-in and pages, end to
// end, on this machine only. Same setup as pnpm test:signin (both sites
// running locally on the TEST database; see scripts/signin-e2e.mjs).
//
// Signs in as a craftUI admin (a user in the test database whose email is
// in craftUI's ADMIN_EMAILS) and as a temporary user without a plan
// (created and deleted here), with craftUI sessions made for the test and
// deleted afterwards. Refuses any database whose name doesn't end in _test,
// and never follows a redirect off this machine.
//
//   pnpm test:dashboard
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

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
const ADMIN_EMAILS = (craftuiEnv.ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);
const MCP = "http://localhost:3100";
const SITE = "http://localhost:3001";
const SITE_AUTH = `Basic ${Buffer.from("craftui:localtest").toString("base64")}`;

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
    userAgent: "dashboard-e2e",
    userId: new ObjectId(userId),
  });
  sessions.push(insertedId);
  const signed = encodeURIComponent(
    `${token}.${createHmac("sha256", SECRET).update(token).digest("base64")}`
  );
  return `better-auth.session_token=${signed}; __Secure-better-auth.session_token=${signed}`;
};

const visibleText = (html) =>
  html
    .replaceAll(/<script[\s\S]*?<\/script>/g, " ")
    .replaceAll(/<!-- -->/g, "")
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll(/\s+/g, " ");
const firstCookie = (response) =>
  (response.headers.get("set-cookie") ?? "").split(";")[0];
const setCookies = (response) => response.headers.getSetCookie?.() ?? [];

/** /dashboard/signin → craftUI → /dashboard/callback, as a browser would. */
const signIn = async (craftuiSession) => {
  const start = await fetch(`${MCP}/dashboard/signin`, { redirect: "manual" });
  const toCraftui = start.headers.get("location") ?? "";
  if (!toCraftui.startsWith(`${SITE}/`)) {
    throw new Error(`Sign-in sent the browser to ${toCraftui || "nowhere"}, not the local craftUI.`);
  }
  const stateCookie = firstCookie(start);
  const atCraftui = await fetch(toCraftui, {
    headers: { authorization: SITE_AUTH, cookie: craftuiSession },
    redirect: "manual",
  });
  const back = atCraftui.headers.get("location") ?? "";
  if (!back.startsWith(`${MCP}/`)) {
    throw new Error(`craftUI sent the browser to ${back || "nowhere"}.`);
  }
  const finished = await fetch(back, { headers: { cookie: stateCookie }, redirect: "manual" });
  const session = setCookies(finished)
    .map((value) => value.split(";")[0])
    .find((value) => value.startsWith("__Host-craftui-dash=") && value.length > 22);
  return { back, location: finished.headers.get("location") ?? "", session, stateCookie };
};

const PAGES = [
  ["/dashboard", "Calls a day"],
  ["/dashboard/searches", "Found nothing"],
  ["/dashboard/goals", "What people are building"],
  ["/dashboard/paid", "Paid items asked for"],
  ["/dashboard/items", "From search to code"],
  ["/dashboard/tweaks", "Changes asked for"],
  ["/dashboard/problems", "Reported problems"],
  ["/dashboard/setups", "shadcn base"],
];

let tempUser = null;
try {
  // Signed out: every page is the sign-in screen, with no data on it.
  for (const [path, heading] of PAGES) {
    const page = visibleText(await fetch(`${MCP}${path}`).then((r) => r.text()));
    check(
      `signed out ${path} → sign-in screen`,
      page.includes("Sign in with craftUI") && !page.includes(heading)
    );
  }
  const robots = await fetch(`${MCP}/dashboard`).then((r) => r.text());
  check("dashboard is noindex", robots.includes('content="noindex, nofollow"'));

  // A forged session cookie is ignored.
  const forged = visibleText(
    await fetch(`${MCP}/dashboard`, {
      headers: { cookie: `__Host-craftui-dash=${crypto.randomUUID()}` },
    }).then((r) => r.text())
  );
  check("unknown session → sign-in screen", forged.includes("Sign in with craftUI"));

  // A callback without the browser's state cookie is refused.
  const noState = await fetch(`${MCP}/dashboard/callback?state=${crypto.randomUUID()}&code=x`, {
    redirect: "manual",
  });
  check(
    "callback without the state cookie → expired",
    (noState.headers.get("location") ?? "").includes("problem=expired")
  );

  // An admin signs in.
  const admin = await db
    .collection("user")
    .findOne({ email: { $in: ADMIN_EMAILS } }, { projection: { _id: 1 } });
  check("an admin user exists in the test database", Boolean(admin));
  const signedIn = await signIn(await sessionCookie(String(admin._id)));
  check(
    "admin → session cookie, back on /dashboard",
    Boolean(signedIn.session) && signedIn.location === "/dashboard",
    signedIn.location
  );
  for (const [path, heading] of PAGES) {
    const response = await fetch(`${MCP}${path}?days=90&server=all`, {
      headers: { cookie: signedIn.session },
    });
    const page = visibleText(await response.text());
    check(`admin ${path}`, response.status === 200 && page.includes(heading), `${response.status}`);
  }

  // The same code can't be used twice.
  const replay = await fetch(signedIn.back, {
    headers: { cookie: signedIn.stateCookie },
    redirect: "manual",
  });
  check(
    "a used sign-in can't be replayed",
    (replay.headers.get("location") ?? "").includes("problem=")
  );

  // Sign out ends the session for good.
  const out = await fetch(`${MCP}/dashboard/signout`, {
    headers: { cookie: signedIn.session },
    method: "POST",
    redirect: "manual",
  });
  const after = visibleText(
    await fetch(`${MCP}/dashboard`, { headers: { cookie: signedIn.session } }).then((r) => r.text())
  );
  check(
    "sign out → session gone",
    out.status === 303 && after.includes("Sign in with craftUI")
  );

  // Someone without a plan (and not an admin) is turned away.
  const now = new Date();
  const inserted = await db.collection("user").insertOne({
    createdAt: now,
    email: `dashboard-e2e-${randomBytes(4).toString("hex")}@example.test`,
    emailVerified: true,
    name: "Dashboard test",
    updatedAt: now,
  });
  tempUser = inserted.insertedId;
  const refused = await signIn(await sessionCookie(String(tempUser)));
  check(
    "not an admin → no session, told why",
    !refused.session && refused.location.includes("problem=not_admin"),
    refused.location
  );
  const told = visibleText(
    await fetch(`${MCP}${refused.location}`).then((r) => r.text())
  );
  check("the screen says it's for admins", told.includes("isn't a craftUI admin"));
} finally {
  await db.collection("session").deleteMany({ _id: { $in: sessions } });
  if (tempUser) {
    await db.collection("user").deleteOne({ _id: tempUser });
  }
  await mongo.close();
}

console.log(failed ? `\n${failed} failed.` : "\nAll dashboard checks passed.");
process.exit(failed ? 1 : 0);
