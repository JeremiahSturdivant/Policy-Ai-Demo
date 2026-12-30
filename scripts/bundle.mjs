// Also produce a portable, local-file version. Only publisher links in the
// source notes should require network access. Fail closed on new asset types.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { strict as assert } from "node:assert";
const files = readdirSync("dist/assets");
const types = {
  svg: "image/svg+xml",
  woff2: "font/woff2",
  webp: "image/webp",
  wasm: "application/wasm",
};
function load(type) {
  const matches = files.filter((f) => f.endsWith("." + type));
  assert.equal(matches.length, 1, type);
  return readFileSync("dist/assets/" + matches[0], "utf8");
}
let js = load("js"),
  css = load("css"),
  html = readFileSync("dist/index.html", "utf8");
for (const name of files.filter((n) => !n.endsWith(".js") && !n.endsWith(".css"))) {
  const mime = types[name.split(".").at(-1)];
  assert(mime, "Unknown resource " + name);
  const data = "data:" + mime + ";base64," + readFileSync("dist/assets/" + name).toString("base64");
  html = html.replaceAll("./assets/" + name, data);
  css = css.replaceAll("./" + name, data);
  js = js.replaceAll(name, data);
}
assert(!/<\/script/i.test(js) && !/<\/style/i.test(css));
html = html
  .replace(
    /<script type="module"[^>]*src="[^"]+"[^>]*><\/script>/,
    () => '<script type="module">' + js + "</script>",
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>");
assert(
  html.includes("<style>") &&
    html.includes("data:application/wasm;base64,") &&
    html.includes("data:image/webp;base64,"),
);
assert(!html.includes("./assets/"));
const credits = [
  "react",
  "react-dom",
  "lucide-react",
  "@fontsource-variable/hanken-grotesk",
  "@fontsource-variable/newsreader",
  "@fontsource/ibm-plex-mono",
]
  .map((pkg) => pkg + "\n" + readFileSync("node_modules/" + pkg + "/LICENSE", "utf8"))
  .join("\n\n");
const license =
  '<template id="third-party-licenses">' +
  credits.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
  "</template>";
for (const [name, source] of [
  ["CivicLens.html", html],
  ["index.html", readFileSync("dist/index.html", "utf8")],
]) {
  writeFileSync(
    "dist/" + name,
    source.replace(/<\/body>\s*<\/html>\s*$/, () => license + "\n</body>\n</html>\n"),
  );
}
console.log("Portable app generated at dist/CivicLens.html");
