import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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

for (const asset of ['styles.css', 'app.js', 'render.js', 'favicon.svg']) {
  cpSync(resolve(srcDir, asset), resolve(distDir, asset));
}

writeFileSync(resolve(distDir, 'data/deals.json'), JSON.stringify(parsedData, null, 2) + '\n', 'utf8');

const safeBootstrapJson = JSON.stringify(parsedData).replaceAll('<', '\\u003c');
const bootstrapTag = `<script id="deals-bootstrap" type="application/json">${safeBootstrapJson}</script>`;
const indexTemplate = readFileSync(resolve(srcDir, 'index.html'), 'utf8');
// Replacement strings expand dollar sequences in prices and offer copy.
const indexBuilt = indexTemplate.replace('<!--__DEALS_BOOTSTRAP__-->', () => bootstrapTag);

writeFileSync(resolve(distDir, 'index.html'), indexBuilt, 'utf8');

console.log(
  `Built dist/ successfully (${parsedData.offers.length} offers, ${parsedData.loyaltyPrograms.programs.length} loyalty programs, ${parsedData.calorieSnapshots.entries.length} calorie snapshots).`
);
