import { copyFileSync, readdirSync, readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const version = pkg.version;
copyFileSync(new URL("../dist/analytics.js", import.meta.url), new URL(`../dist/analytics-${version}.js`, import.meta.url));
console.log(`wrote dist/analytics-${version}.js`);

// Keep published immutable filenames available without rebuilding their contents.
const archivedBundles = new URL("../releases/", import.meta.url);
for (const filename of readdirSync(archivedBundles)) {
  if (!/^analytics-\d+\.\d+\.\d+\.js$/.test(filename)) continue;
  if (filename === `analytics-${version}.js`) throw new Error(`Version ${version} is already archived`);
  copyFileSync(new URL(filename, archivedBundles), new URL(`../dist/${filename}`, import.meta.url));
}
