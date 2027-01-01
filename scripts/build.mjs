import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { bundleScripts, offlinePage } from './offline.mjs';
import { validateDataset } from './validate-data.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = resolve(rootDir, 'src');
const dataPath = resolve(rootDir, 'data/deals.json');
const distDir = resolve(rootDir, 'dist');

const rawData = readFileSync(dataPath, 'utf8');
const parsedData = JSON.parse(rawData);
const errors = validateDataset(parsedData);

if (errors.length > 0) {
  console.error('Build aborted: data/deals.json failed validation:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

rmSync(distDir, { recursive: true, force: true });
mkdirSync(resolve(distDir, 'data'), { recursive: true });

for (const asset of ['styles.css', 'pickup.css', 'app.js', 'render.js', 'pickup.js', 'favicon.svg']) {
  cpSync(resolve(srcDir, asset), resolve(distDir, asset));
}

writeFileSync(resolve(distDir, 'data/deals.json'), JSON.stringify(parsedData, null, 2) + '\n', 'utf8');

const safeBootstrapJson = JSON.stringify(parsedData).replaceAll('<', '\\u003c');
const bootstrapTag = `<script id="deals-bootstrap" type="application/json">${safeBootstrapJson}</script>`;
const indexTemplate = readFileSync(resolve(srcDir, 'index.html'), 'utf8');
// Replacement strings expand dollar sequences in prices and offer copy.
const indexBuilt = indexTemplate.replace('<!--__DEALS_BOOTSTRAP__-->', () => bootstrapTag);

// Keep source modules available for older cached pages. The new entry
// point requests only the fingerprinted pair and icon, even on first load.
const read = file => readFileSync(resolve(srcDir, file), 'utf8');
const script = bundleScripts(read);
const css = read('styles.css') + '\n' + read('pickup.css');
mkdirSync(resolve(distDir, 'assets'), { recursive: true });
function asset(kind, text) {
  const id = createHash('sha256').update(text).digest('hex').slice(0, 16);
  const file = 'assets/ledger-' + id + '.' + kind;
  writeFileSync(resolve(distDir, file), text, 'utf8');
  return './' + file;
}
const stylesheet = asset('css', css);
const entry = asset('js', script);
const favicon = asset('svg', read('favicon.svg'));
const web = indexBuilt.replaceAll('./favicon.svg', favicon)
  .replace('href="./styles.css"', 'href="' + stylesheet + '"')
  .replace('<link rel="stylesheet" href="./pickup.css" />', '<script defer src="' + entry + '"></script>')
  .replace('<script type="module" src="./app.js"></script>', '');
writeFileSync(resolve(distDir, 'index.html'), web, 'utf8');
const portable = offlinePage(indexBuilt, read, script);
writeFileSync(resolve(distDir, 'valueledger.html'), portable, 'utf8');

console.log(
  `Built dist/ successfully (${parsedData.offers.length} offers, ${parsedData.loyaltyPrograms.programs.length} loyalty programs, ${parsedData.calorieSnapshots.entries.length} calorie snapshots).`
);
