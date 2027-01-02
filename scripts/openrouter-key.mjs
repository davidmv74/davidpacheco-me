// Gets an OpenRouter API key through OAuth (PKCE) without ever printing it.
//   node scripts/openrouter-key.mjs start          prints a sign-in link
//   node scripts/openrouter-key.mjs finish <code>  saves the key to .env
// https://openrouter.ai/docs/guides/overview/auth/oauth
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), ".."));

const LABEL = "Workshop";
const PKCE_FILE = ".openrouter-pkce";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function isIgnored(file) {
  try {
    execFileSync("git", ["check-ignore", "-q", file]);
    return true;
  } catch {
    return false;
  }
}

const isTracked = (file) => execFileSync("git", ["ls-files", file], { encoding: "utf8" }).trim() !== "";

function addLine(file, line) {
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (text.split(/\r?\n/).includes(line)) return;
  appendFileSync(file, `${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`);
}

function protect(file) {
  if (isTracked(file)) fail(`${file} is tracked by git, so nothing was written to it.`);
  if (!isIgnored(file)) addLine(".gitignore", file);
  if (!isIgnored(file)) fail(`${file} is still not ignored by git, so nothing was written to it.`);
  if (existsSync("Dockerfile")) addLine(".dockerignore", file);
}

function start() {
  if (existsSync(PKCE_FILE)) fail(`A link is already in use. Finish it, or delete ${PKCE_FILE} to start over.`);
  protect(PKCE_FILE);
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  writeFileSync(PKCE_FILE, verifier, { mode: 0o600, flag: "wx" });
  console.log(
    `https://openrouter.ai/auth?code_challenge=${challenge}&code_challenge_method=S256` +
      `&key_label=${encodeURIComponent(LABEL)}&limit=10&expiration=30-days`,
  );
}

async function finish(code) {
  if (!code) fail("Usage: node scripts/openrouter-key.mjs finish <code>");
  if (!existsSync(PKCE_FILE)) fail("No sign-in is in progress. Run start first.");
  const keyFile = isTracked(".env") ? ".env.local" : ".env";
  protect(keyFile);

  const response = await fetch("https://openrouter.ai/api/v1/auth/keys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code,
      code_verifier: readFileSync(PKCE_FILE, "utf8").trim(),
      code_challenge_method: "S256",
    }),
  });
  if (response.status === 400 || response.status === 403) {
    rmSync(PKCE_FILE);
    fail(`HTTP ${response.status}: the code was invalid, expired or already used. Run start again.`);
  }
  if (!response.ok) fail(`The exchange failed with HTTP ${response.status}.`);
  const { key } = await response.json();
  if (typeof key !== "string" || !key) fail("The response held no key.");

  const lines = existsSync(keyFile) ? readFileSync(keyFile, "utf8").replace(/\n$/, "").split("\n") : [];
  const kept = lines.filter((line) => !/^\s*(export\s+)?OPENROUTER_API_KEY\s*=/.test(line));
  writeFileSync(keyFile, [...kept, `OPENROUTER_API_KEY=${key}`, ""].join("\n"), { mode: 0o600 });
  chmodSync(keyFile, 0o600);
  rmSync(PKCE_FILE);
  console.log(`Saved OPENROUTER_API_KEY to ${keyFile}.`);
}

const [command, argument] = process.argv.slice(2);
if (command === "start") start();
else if (command === "finish") await finish(argument);
else fail("Usage: node scripts/openrouter-key.mjs start | finish <code>");
