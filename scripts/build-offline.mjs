// Offline build used only inside the restricted design workspace (no npm access).
// Production uses `npm run build` (Vite + @tailwindcss/vite). Same sources, same CSS.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const NM = process.env.OFFLINE_NM ?? '/opt/npm-tools/node_modules';
const require = createRequire(NM + '/');
const esbuild = require('esbuild');
const { compile } = await import(NM + '/tailwindcss/dist/lib.mjs');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist-offline');
fs.mkdirSync(out, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(root, 'src/main.tsx')],
  bundle: true,
  outfile: path.join(out, 'app.js'),
  format: 'esm',
  jsx: 'automatic',
  nodePaths: [NM],
  loader: { '.css': 'empty' },
  define: { 'process.env.NODE_ENV': process.env.PROD ? '"production"' : '"development"' },
  minify: !!process.env.PROD,
  sourcemap: !process.env.PROD,
  logLevel: 'warning',
});

// Tailwind: naive candidate extraction from source files.
const files = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name);
  e.isDirectory() ? walk(p) : /\.(tsx?|html)$/.test(e.name) && files.push(p);
});
walk(path.join(root, 'src'));
const candidates = new Set();
for (const f of files) for (const t of fs.readFileSync(f, 'utf8').split(/[\s"'`{}()<>,;]+/)) if (t) candidates.add(t);

const twBase = NM + '/tailwindcss/';
const cssIn = fs.readFileSync(path.join(root, 'src/styles/index.css'), 'utf8');
const compiler = await compile(cssIn, {
  base: root,
  loadStylesheet: async (id, base) => {
    const p = id === 'tailwindcss' ? twBase + 'index.css' : path.resolve(base, id);
    return { content: fs.readFileSync(p, 'utf8'), base: path.dirname(p), path: p };
  },
});
fs.writeFileSync(path.join(out, 'app.css'), compiler.build([...candidates]));

for (const page of ['index.html', 'field.html']) {
  fs.writeFileSync(
    path.join(out, page),
    fs.readFileSync(path.join(root, page), 'utf8')
      .replace('<script type="module" src="/src/main.tsx"></script>', '<link rel="stylesheet" href="./app.css" /><script type="module" src="./app.js"></script>'),
  );
}
fs.cpSync(path.join(root, 'public'), out, { recursive: true });
console.log('offline build ok →', out);
