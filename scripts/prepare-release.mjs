// Collects the finished Mac build into release/ with the latest.json file that installed apps
// read to find updates. Usage: node scripts/prepare-release.mjs <bundle folder>
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const bundle = process.argv[2];
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const { pubkey, endpoints } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).plugins.updater;

const find = (folder, ending) => {
  const matches = readdirSync(join(bundle, folder)).filter((name) => name.endsWith(ending));
  if (matches.length !== 1) throw new Error(`Expected one ${ending} in ${folder}, found ${matches.length}`);
  return join(bundle, folder, matches[0]);
};

// Both are base64 text whose second line holds, after 2 bytes, the 8-byte id of the key.
const keyId = (text) =>
  Buffer.from(Buffer.from(text, "base64").toString().split("\n")[1], "base64").subarray(2, 10).toString("hex");

const signature = readFileSync(find("macos", ".app.tar.gz.sig"), "utf8").trim();
if (keyId(signature) !== keyId(pubkey)) {
  throw new Error("TAURI_SIGNING_PRIVATE_KEY doesn't match the public key in tauri.conf.json, so installed apps would refuse this update.");
}

mkdirSync("release", { recursive: true });
copyFileSync(find("dmg", ".dmg"), "release/GM-Companion.dmg");
copyFileSync(find("macos", ".app.tar.gz"), "release/GM-Companion.app.tar.gz");

const url = endpoints[0].replace("latest/download/latest.json", `download/v${version}/GM-Companion.app.tar.gz`);
const platform = { signature, url };
writeFileSync(
  "release/latest.json",
  JSON.stringify(
    { version, pub_date: new Date().toISOString(), platforms: { "darwin-aarch64": platform, "darwin-x86_64": platform } },
    null,
    2,
  ),
);
