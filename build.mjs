import { checkSample } from './tools/play-build.mjs';
import { brotliCompressSync } from 'node:zlib';
// Builds the site into public/. No packages needed: node build.mjs
// node build.mjs --release also refuses to finish while anything in site.config.json is missing.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), at = (...p) => path.join(here, ...p), read = f => fs.readFileSync(at(f), 'utf8');
const release = process.argv.includes('--release'), cfg = JSON.parse(read('site.config.json')), out = at('public');
const webTree = process.env.TAPEOUT_WEB_TREE || path.join(process.env.HOME ?? '', '.t3/worktrees/Tapeout/web');
const manual = [at('manual'), at('../VirtualLogicSimulator/VirtualLogicSimulator/assets/manual'), path.join(webTree, 'assets/manual')].find(d => fs.existsSync(d));
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const need = { domain: 'the web address, for example example.com', kitFormId: 'the number of the Kit form', discord: 'the Discord invite', contactEmail: 'a contact address you are happy to show in public', maker: 'the name for the copyright line' };
const missing = Object.keys(need).filter(k => !cfg[k]);
if (cfg.kitFormId && !/^\d+$/.test(cfg.kitFormId)) throw new Error('kitFormId should be only digits.');
if (cfg.domain && !/^[a-z0-9.-]+$/.test(cfg.domain)) throw new Error('domain should look like example.com, without https:// or a slash.');

const url = cfg.domain ? 'https://' + cfg.domain : '', bobbin = read('src/bobbin.svg'), layout = read('src/layout.html'), form = read('src/form.html');
const mail = cfg.contactEmail ? `<a href="mailto:${esc(cfg.contactEmail)}">${esc(cfg.contactEmail)}</a>` : '';
const common = {
  discord: esc(cfg.discord), bobbin, url,
  contact: mail || `the <a href="${esc(cfg.discord)}">Discord</a>`,
  contactPlain: mail || `<a href="${esc(cfg.discord)}">Discord</a>`,
  contactLink: mail ? `<a href="mailto:${esc(cfg.contactEmail)}">Contact</a>` : '',
  copyright: `© ${new Date().getFullYear()} ${esc(cfg.maker || cfg.name)}`,
  demoButton: cfg.demo ? `<a class="tape" href="${esc(cfg.demo)}">Get the demo</a>` : `<a class="tape" href="${esc(cfg.discord)}">Join the Discord</a>`,
  pressSize: Math.round(fs.statSync(at('src/assets/press/tapeout-press-kit.zip')).size / 1e6) + ' MB',
  makerRow: cfg.maker ? `<dt>Made by</dt><dd>${esc(cfg.maker)}</dd>` : '',
  open: cfg.kitFormId ? 'yes' : 'no', kitAction: cfg.kitFormId ? `https://app.kit.com/forms/${cfg.kitFormId}/subscriptions` : '/#join'
};
const fill = (t, v) => t.replace(/\{\{([\w:-]+)\}\}/g, (all, k) => { if (k.startsWith('form:')) return fill(form, { ...v, id: k.slice(5) }).trim(); if (!(k in v)) throw new Error('Unknown slot ' + all); return v[k]; });

const play = process.env.TAPEOUT_PLAY || [at('play'), at('../VirtualLogicSimulator/VirtualLogicSimulator/tools/WebEngine/out/play'), path.join(webTree, 'tools/WebEngine/out/play')].find(d => fs.existsSync(path.join(d, 'sample.json')));
if (release && (!play || !manual || missing.length)) throw Error('Missing browser sample, manual or site configuration. Build the Release sample first.');
const keep = f => !path.basename(f).startsWith('.') && !/ \d+\.\w+$/.test(path.basename(f));
// SiteGround serves JS, CSS and JSON directly, with long browser cache lifetimes.
const stamp = (f, dir = out) => f + '?v=' + crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex').slice(0, 8);
function versionResources(file, pattern) {
  const text = fs.readFileSync(file, 'utf8').replace(pattern, (_, quote, url) => quote + stamp(url, path.dirname(file)) + quote);
  fs.writeFileSync(file, text);
  if (fs.existsSync(file + '.br')) fs.writeFileSync(file + '.br', brotliCompressSync(text));
}
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
fs.cpSync(at('src/assets'), path.join(out, 'assets'), { recursive: true, filter: keep });
if (manual) {
  const dir = path.join(out, 'manual');
  fs.cpSync(manual, dir, { recursive: true, filter: keep });
  for (const page of fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.html'))) {
    versionResources(path.join(dir, page), /(["'])((?:\.\.\/)*(?:js|css)\/[\w.-]+\.(?:js|css))\1/g);
  }
}
if (play) {
  fs.cpSync(play, path.join(out, 'play'), { recursive: true, filter: keep });
  // Process dependencies first so a change to parts.json also changes the URL of each importer.
  for (const name of ['saves.js', 'main.js', 'boot.js', 'index.html']) {
    versionResources(path.join(out, 'play', name), /(["'])((?:\.\/)?[\w-]+\.js|play\.css|(?:files|parts)\.json)\1/g);
  }
  if (release) {
    const revision = checkSample(path.join(out, 'play'), path.join(out, 'manual'));
    fs.writeFileSync(path.join(out, 'play', 'revision.json'), JSON.stringify(revision, null, 2));
    console.log('Browser sample ' + revision.build + ' from ' + revision.source);
  }
} else console.warn('Missing browser sample. The Play button will not work.');
fs.writeFileSync(path.join(out, '.assetsignore'), '*.br\n'); // Cloudflare makes its own small copies.

const pages = [];
for (const file of fs.readdirSync(at('src/pages')).filter(f => f.endsWith('.html'))) {
  const src = read('src/pages/' + file), m = src.match(/^<!--\n([\s\S]*?)\n-->\n/); if (!m) throw new Error(file + ' has no header block.');
  const meta = Object.fromEntries(m[1].split('\n').map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })), name = file.replace('.html', '');
  const where = name === 'index' ? '/' : name === '404' ? '/404' : `/${name}/`, hide = meta.hidden === 'true';
  const v = { ...common, title: esc(meta.title), desc: esc(meta.desc), body: meta.body || 'plain',
    robots: hide ? '<meta name="robots" content="noindex">\n' : '',
    social: url && !hide ? `<link rel="canonical" href="${url}${where}">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="${esc(cfg.name)}">\n<meta property="og:title" content="${esc(meta.title)}">\n<meta property="og:description" content="${esc(meta.desc)}">\n<meta property="og:url" content="${url}${where}">\n<meta property="og:image" content="${url}/assets/img/share.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="The Tapeout logo above a circuit made of tape">\n<meta name="twitter:card" content="summary_large_image">\n` : '',
    scripts: (meta.live === 'true' ? '<script defer src="/assets/js/tape.min.js"></script>\n' : '') + (meta.live || meta.script ? '<script defer src="/assets/js/site.js"></script>\n' : '') };
  v.content = fill(src.slice(m[0].length), v).trim();
  const html = fill(layout, v).replace(/(href|src)="(\/assets\/(?:css|js|press)\/[^"?]+)"/g, (all, a, f) => `${a}="${stamp(f)}"`);
  const to = name === 'index' || name === '404' ? `${name}.html` : `${name}/index.html`; fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.writeFileSync(path.join(out, to), html);
  if (!hide) pages.push(where);
}

fs.copyFileSync(at('src/assets/img/icon-180.png'), path.join(out, 'favicon.ico')); // browsers ask for this on pages without an icon, such as the manual
fs.writeFileSync(path.join(out, '_redirects'), [['/discord', cfg.discord], ['/steam', cfg.steam], ['/demo', cfg.demo]].filter(r => r[1]).map(r => `${r[0]} ${r[1]} 302`).join('\n') + '\n');
// Static hosts may ignore _redirects. Preserve a usable, accessible short link.
if (cfg.discord) {
  fs.mkdirSync(path.join(out, 'discord'), { recursive: true });
  fs.writeFileSync(path.join(out, 'discord/index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><title>Tapeout on Discord</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${esc(cfg.discord)}"><a href="${esc(cfg.discord)}">Join Tapeout on Discord</a></html>`);
}
fs.writeFileSync(path.join(out, '_headers'), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; form-action 'self' https://app.kit.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'
/manual/*
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'
/play/*
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'none'
  Cache-Control: no-cache
/play/_framework/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/assets/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/assets/css/*
  Cache-Control: public, max-age=31536000, immutable
/assets/js/*
  Cache-Control: public, max-age=31536000, immutable
/assets/img/*
  Cache-Control: public, max-age=86400
`);
fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nAllow: /\n' + (url ? `Sitemap: ${url}/sitemap.xml\n` : ''));
if (url) fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pages, '/manual/'].map(p => `<url><loc>${url}${p}</loc></url>`).join('\n')}\n</urlset>\n`);

const all = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()), size = all.reduce((n, f) => n + fs.statSync(path.join(f.parentPath, f.name)).size, 0);

// Apache / SiteGround configuration (mirrors _headers and _redirects, which only Cloudflare reads).
const redirectRules = [['/discord', cfg.discord], ['/steam', cfg.steam], ['/demo', cfg.demo]]
  .filter(r => r[1])
  .map(([from, to]) => `Redirect 302 ${from} ${to}`)
  .join('\n');

fs.writeFileSync(path.join(out, '.htaccess'), `Options -Indexes
ErrorDocument 404 /404.html

# Block Cloudflare-only metadata files from being served directly
<FilesMatch "^(_headers|_redirects|\\.assetsignore)$">
  Require all denied
</FilesMatch>

# MIME types for WebAssembly, fonts, and web manifests
<IfModule mod_mime.c>
  AddType application/wasm .wasm
  AddType application/manifest+json .webmanifest
  AddType font/woff2 .woff2
</IfModule>

# Short links
${redirectRules}

# Security headers
<IfModule mod_headers.c>
  <FilesMatch "\\.html$">
    Header always set Cache-Control "private, no-cache"
  </FilesMatch>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
  Header always set Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; form-action 'self' https://app.kit.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
</IfModule>
`);

for (const dir of ['assets/fonts', 'assets/css', 'assets/js']) {
  const full = path.join(out, dir);
  if (fs.existsSync(full)) {
    fs.writeFileSync(path.join(full, '.htaccess'), `<IfModule mod_headers.c>\n  Header always set Cache-Control "public, max-age=31536000, immutable"\n</IfModule>\n`);
  }
}
if (fs.existsSync(path.join(out, 'assets/img'))) {
  fs.writeFileSync(path.join(out, 'assets/img/.htaccess'), `<IfModule mod_headers.c>\n  Header always set Cache-Control "public, max-age=86400"\n</IfModule>\n`);
}
if (fs.existsSync(path.join(out, 'manual'))) {
  fs.writeFileSync(path.join(out, 'manual/.htaccess'), `<IfModule mod_headers.c>
  Header always set Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'"
</IfModule>
`);
}
if (fs.existsSync(path.join(out, 'play'))) {
  fs.writeFileSync(path.join(out, 'play/.htaccess'), `<IfModule mod_headers.c>
  Header always set Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'none'"
  Header always set Cache-Control "no-cache"
</IfModule>

# Serve precompressed Brotli game assets when the browser supports br
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTP:Accept-Encoding} br
  RewriteCond %{REQUEST_FILENAME}.br -f
  RewriteRule ^(.+\\.(?:wasm|js|css|json|html))$ $1.br [L]
</IfModule>

<IfModule mod_mime.c>
  AddEncoding br .br
</IfModule>

<FilesMatch "\\.wasm\\.br$">
  ForceType application/wasm
  <IfModule mod_headers.c>
    Header set Content-Encoding br
    Header append Vary Accept-Encoding
  </IfModule>
  SetEnv no-gzip 1
</FilesMatch>
<FilesMatch "\\.js\\.br$">
  ForceType text/javascript
  <IfModule mod_headers.c>
    Header set Content-Encoding br
    Header append Vary Accept-Encoding
  </IfModule>
  SetEnv no-gzip 1
</FilesMatch>
<FilesMatch "\\.css\\.br$">
  ForceType text/css
  <IfModule mod_headers.c>
    Header set Content-Encoding br
    Header append Vary Accept-Encoding
  </IfModule>
  SetEnv no-gzip 1
</FilesMatch>
<FilesMatch "\\.json\\.br$">
  ForceType application/json
  <IfModule mod_headers.c>
    Header set Content-Encoding br
    Header append Vary Accept-Encoding
  </IfModule>
  SetEnv no-gzip 1
</FilesMatch>
<FilesMatch "\\.html\\.br$">
  ForceType text/html
  <IfModule mod_headers.c>
    Header set Content-Encoding br
    Header append Vary Accept-Encoding
  </IfModule>
  SetEnv no-gzip 1
</FilesMatch>
`);
}
if (fs.existsSync(path.join(out, 'play/_framework'))) {
  fs.writeFileSync(path.join(out, 'play/_framework/.htaccess'), `<IfModule mod_headers.c>
  Header always set Cache-Control "public, max-age=31536000, immutable"
</IfModule>
`);
}

console.log(`Built ${pages.length} public pages, ${all.length} files, ${(size / 1e6).toFixed(1)} MB in public/`);
if (!manual) console.log('The manual was not found, so /manual/ is empty.');
if (missing.length) { console.log('\nStill missing in site.config.json:'); missing.forEach(k => console.log(`  ${k}: ${need[k]}`)); }
if (release && (missing.length || !manual)) { console.error('\nNot ready to publish.'); process.exit(1); }
