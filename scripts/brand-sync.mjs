// Keeps craftUI's brand layer in this project byte for byte.
//
//   pnpm brand:sync    copy the files from ../craftUI-Pro
//   pnpm brand:check   fail if any copied file differs (CI, before a release)
//
// It starts from the roots in brand-sync.json, follows every "@/..." import
// and CSS @import, and copies each file it reaches, so a component always
// arrives with what it needs. Files listed under "owned" are this project's
// own (the site name, its routes, its links): they keep their craftUI shape
// but hold MCP values, so they are never copied and their imports are not
// followed. Imports from "next/..." must be ones the shims in shims/ cover.
//
// The list of copied files is written to brand-sync.lock.json, so a file
// craftUI stops using is noticed and removed here too.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const CONFIG = JSON.parse(readFileSync(join(ROOT, "brand-sync.json"), "utf8"));
const SOURCE = resolve(ROOT, CONFIG.source);
const LOCK = join(ROOT, "brand-sync.lock.json");
const CHECK = process.argv.includes("--check");

const EXTENSIONS = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", ".json", ".css"];
const INDEXES = ["/index.ts", "/index.tsx"];

if (!existsSync(SOURCE)) {
  console.error(`craftUI not found at ${SOURCE} (brand-sync.json "source").`);
  process.exit(1);
}

const owned = new Set(CONFIG.owned);
const shimmed = new Set(CONFIG.shimmed);

/** The file an import points at, relative to craftUI's root, or null. */
const resolveFile = (fromDir, spec) => {
  const base = spec.startsWith("@/")
    ? join(SOURCE, spec.slice(2))
    : resolve(fromDir, spec);
  for (const candidate of [
    ...EXTENSIONS.map((ext) => base + ext),
    ...INDEXES.map((index) => base + index),
  ]) {
    if (existsSync(candidate) && !candidate.endsWith("/")) {
      try {
        readFileSync(candidate);
        return relative(SOURCE, candidate);
      } catch {
        // a folder: try the next candidate
      }
    }
  }
  return null;
};

const IMPORT_PATTERN =
  /(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|import\s*["']([^"']+)["']/g;
const CSS_IMPORT_PATTERN = /@import\s+["']([^"']+)["']/g;

const copied = new Set();
const packages = new Set();
const missingShims = new Map();
const unresolved = [];

const visit = (file) => {
  if (copied.has(file) || owned.has(file)) {
    return;
  }
  copied.add(file);
  // Images and other assets are copied as they are; only code has imports.
  if (!/\.(?:[cm]?[jt]sx?|css)$/.test(file)) {
    return;
  }
  const text = readFileSync(join(SOURCE, file), "utf8");
  const dir = dirname(join(SOURCE, file));
  const pattern = file.endsWith(".css") ? CSS_IMPORT_PATTERN : IMPORT_PATTERN;
  for (const match of text.matchAll(pattern)) {
    const spec = match[1] ?? match[2] ?? match[3];
    if (spec.startsWith("@/") || spec.startsWith(".")) {
      const target = resolveFile(dir, spec);
      if (target) {
        visit(target);
      } else {
        unresolved.push(`${file} → ${spec}`);
      }
    } else if (spec.startsWith("node:")) {
      // Built into Node and Workers (nodejs_compat): nothing to install.
    } else if (spec.startsWith("next/") || spec === "next") {
      if (!shimmed.has(spec)) {
        missingShims.set(spec, [...(missingShims.get(spec) ?? []), file]);
      }
    } else {
      const name = spec.startsWith("@")
        ? spec.split("/").slice(0, 2).join("/")
        : spec.split("/")[0];
      packages.add(name);
    }
  }
};

for (const root of CONFIG.roots) {
  if (!existsSync(join(SOURCE, root))) {
    console.error(`Root not found in craftUI: ${root}`);
    process.exit(1);
  }
  visit(root);
}

const files = [...copied].sort();
const previous = existsSync(LOCK)
  ? JSON.parse(readFileSync(LOCK, "utf8")).files
  : [];

let problems = 0;

if (unresolved.length > 0) {
  problems += unresolved.length;
  console.error(`Imports that point at no file:\n  ${unresolved.join("\n  ")}`);
}
if (missingShims.size > 0) {
  problems += missingShims.size;
  for (const [spec, from] of missingShims) {
    console.error(`"${spec}" has no shim (shims/), used by: ${from.join(", ")}`);
  }
}

if (CHECK) {
  for (const file of files) {
    const here = join(ROOT, file);
    if (!existsSync(here)) {
      console.error(`missing   ${file}`);
      problems += 1;
    } else if (
      !readFileSync(here).equals(readFileSync(join(SOURCE, file)))
    ) {
      console.error(`differs   ${file}`);
      problems += 1;
    }
  }
  for (const file of previous) {
    if (!copied.has(file)) {
      console.error(`unused    ${file} (craftUI no longer needs it: run brand:sync)`);
      problems += 1;
    }
  }
} else {
  for (const file of files) {
    const here = join(ROOT, file);
    mkdirSync(dirname(here), { recursive: true });
    writeFileSync(here, readFileSync(join(SOURCE, file)));
  }
  for (const file of previous) {
    if (!copied.has(file) && !owned.has(file)) {
      rmSync(join(ROOT, file), { force: true });
      console.log(`removed   ${file}`);
    }
  }
  writeFileSync(
    LOCK,
    `${JSON.stringify({ files, packages: [...packages].sort() }, null, 2)}\n`
  );
}

// Packages the copied files import must be installed at the exact version
// craftUI has installed, so both sites run the same code. React is the
// framework's business on each side and is left out.
const installed = (root, name) => {
  const file = join(root, "node_modules", name, "package.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).version : null;
};
const fixes = [];
for (const name of [...packages].sort()) {
  if (name === "react" || name === "react-dom") {
    continue;
  }
  const theirs = installed(SOURCE, name);
  const mine = installed(ROOT, name);
  if (!theirs) {
    console.error(`package   ${name}: not installed in craftUI (run pnpm install there)`);
    problems += 1;
  } else if (mine !== theirs) {
    console.error(`package   ${name}: craftUI runs ${theirs}, this project ${mine ?? "nothing"}`);
    fixes.push(`${name}@${theirs}`);
    problems += 1;
  }
}
if (fixes.length > 0) {
  console.error(`To match: pnpm add --save-exact ${fixes.join(" ")}`);
}

console.log(
  `${CHECK ? "Checked" : "Copied"} ${files.length} brand files from craftUI${problems ? `, ${problems} problem(s)` : ", all in step"}.`
);
process.exit(problems > 0 ? 1 : 0);
