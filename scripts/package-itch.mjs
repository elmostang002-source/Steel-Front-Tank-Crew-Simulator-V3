import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const indexPath = path.join(distDir, 'index.html');
const zipName = 'steel-front-itch.zip';
const zipPath = path.join(distDir, zipName);

if (!fs.existsSync(indexPath)) {
  console.error('Error: dist/index.html not found. Run "npm run build" first.');
  process.exit(1);
}

const html = fs.readFileSync(indexPath, 'utf8');
if (/(?:src|href)=["']\/(?!\/)/.test(html)) {
  console.error('Error: dist/index.html still contains root-absolute asset paths. Check vite.config.ts base: "./".');
  process.exit(1);
}

if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

let packaged = false;
try {
  execFileSync('zip', ['-r', '-q', zipName, '.', '-x', '*.zip', 'assets/aistudio/*', 'assets/aistudio/**'], {
    cwd: distDir,
    stdio: 'inherit',
  });
  packaged = true;
} catch {
  // Fallback to Python zipfile if zip CLI is unavailable
  const pyScript = [
    'import os, zipfile',
    `dist = ${JSON.stringify(distDir)}`,
    `out = ${JSON.stringify(zipPath)}`,
    'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:',
    '    for dirpath, _, filenames in os.walk(dist):',
    '        rel_dir = os.path.relpath(dirpath, dist)',
    '        if rel_dir.replace("\\\\", "/").startswith("assets/aistudio"): continue',
    '        for fn in filenames:',
    '            if fn.endswith(".zip"): continue',
    '            full = os.path.join(dirpath, fn)',
    '            rel = os.path.relpath(full, dist)',
    '            zf.write(full, rel)',
  ].join('\n');
  execFileSync('python3', ['-c', pyScript], { stdio: 'inherit' });
  packaged = true;
}

if (!packaged || !fs.existsSync(zipPath)) {
  console.error('Error: Failed to create itch.io zip bundle.');
  process.exit(1);
}

const stats = fs.statSync(zipPath);
const kb = (stats.size / 1024).toFixed(1);
console.log(`itch.io HTML5 package ready: dist/${zipName} (${kb} KB)`);
