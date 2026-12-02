#!/usr/bin/env node
// Builds every free/<slug>.json into ../c/<slug>/ (free-hosted client sites) using build.js (DataSpark internal helper).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const TMP = path.join(require('os').tmpdir(), 'ds-free-build');
const OUTROOT = path.join(ROOT, '..', 'c');
for (const f of fs.readdirSync(path.join(ROOT, 'free')).filter((x) => x.endsWith('.json'))) {
  const name = f.replace(/\.json$/, '');
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(TMP, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'build.js'), path.join(TMP, 'build.js'));
  fs.copyFileSync(path.join(ROOT, 'free', f), path.join(TMP, 'site.config.json'));
  if (fs.existsSync(path.join(ROOT, 'assets'))) fs.cpSync(path.join(ROOT, 'assets'), path.join(TMP, 'assets'), { recursive: true });
  execFileSync('node', ['build.js'], { cwd: TMP, stdio: 'inherit' });
  const dest = path.join(OUTROOT, name);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(TMP, 'dist'), dest, { recursive: true });
}
fs.rmSync(TMP, { recursive: true, force: true });
