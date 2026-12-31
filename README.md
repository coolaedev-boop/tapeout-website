# Tapeout website

Plain HTML, CSS and JavaScript. Node is the only thing you need, and there is nothing to install.

```sh
node tools/sync-game.mjs  # copies verified manual/ and play/ from the game worktree
node build.mjs            # builds public/ and lists what is still missing
node serve.mjs            # shows it at http://localhost:4173, on this computer only
node build.mjs --release  # the same build, but it stops if anything is missing
```

| Where | What |
| --- | --- |
| `site.config.json` | Domain, Kit form number, Discord link, contact address, maker name, store and demo links |
| `src/pages/` | One file per page. The block at the top sets the title and description |
| `src/form.html` | The wishlist form, used twice on the front page |
| `src/assets/js/site.js` | The live boards, film, tabs and form |
| `src/assets/js/tape.min.js` | The game's tape prototype (`engine.js` and `draw.js` from `Prototypes/tape-editor`), minified with esbuild |
| `emails/` | Drafts for the three emails |
| `tools/check.mjs` | Tests in headless Chrome. It needs `puppeteer-core` from any folder |

The release builds from the website repo's `manual/` and `play/` snapshots. Deploying the site does not rebuild the game.

## Before it goes live

1. Register the domain and fill in `site.config.json`.
2. In Kit, make one form. Turn "Auto-confirm new subscribers" off. Set the page after signing up to `https://YOUR-DOMAIN/thanks/` and the page after confirming to `https://YOUR-DOMAIN/confirmed/`. Add a custom field named `source`.
3. Verify the domain for sending in Kit, and add a postal address that isn't your home.
4. Run `node build.mjs --release`, then the tests.
5. Push to `main` on GitHub — `.github/workflows/deploy.yml` builds `public/` (including SiteGround `.htaccess` security/CSP/Brotli rules) and syncs it to SiteGround over SSH + `rsync`.
6. Sign up with your own address and follow it all the way to `/confirmed/`.

## Automatic SiteGround deployment (GitHub Actions)

`.github/workflows/deploy.yml` runs `node build.mjs --release` on every push to `main` and syncs `public/` to SiteGround via `rsync` over SSH (port `18765`, strict host-key checking, atomic `--delay-updates`, preserving `.well-known/`).

After the upload, the workflow purges the SiteGround page cache for both `playtapeout.com` and `www.playtapeout.com`. It compares the public pages and game manifests with the build using ordinary URLs. A mismatch fails the deployment check even if the upload succeeded.

Configure these in GitHub **Settings → Environments → `production`**:
- **Secrets:**
  - `SG_HOST` — SiteGround server hostname (from Site Tools → Devs → SSH Keys Manager)
  - `SG_USER` — SiteGround SSH username
  - `SG_SSH_KEY` — dedicated `ed25519` private key (add the `.pub` key in SiteGround SSH Keys Manager)
  - `SG_KNOWN_HOSTS` — output of `ssh-keyscan -p 18765 <SG_HOST>`
- **Variables (optional):**
  - `SG_TARGET_DIR` — defaults to `www/playtapeout.com/public_html`
  - `SG_PORT` — defaults to `18765`

To update the browser sample and manual, set `TAPEOUT_WEB_TREE` to the game checkout containing the intended Release build before running `node tools/sync-game.mjs`. By default the script checks the `web` worktree first, which may have an older sample. Check the source and level count in `play/sample.json`, verify with `node build.mjs --release`, commit, and push.

Until `kitFormId` is set, the form tells people the wishlist isn't open and saves nothing.

## Seeing the count

Kit's Subscribers page shows the confirmed total. Links like `https://YOUR-DOMAIN/?utm_source=youtube` are remembered, so you can filter by `source`. Keep exported lists out of Git.

## Speed numbers

`/speed/` and the front page quote measurements from the game's `docs/phase3-cpu-projection.md` and `docs/phase4-batching.md` (December 2026), plus the two "waiting" boards measured on December 25, 2026. Check them again when the simulator changes.
