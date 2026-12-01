# Apetown npm release

The npm archive contains runnable source, not git history. This is **not** a way to conceal shipped source: anyone can download and inspect a public npm tarball. Obtain owner approval for the exact payload and license before publishing. Do not publish the repository or attach private provenance. The inherited MIT license is included; confirm that licensing choice with the owner.

## 1. Verify the name and version

From an authenticated npm account with publishing rights, run:

```sh
npm whoami
npm view apetown name version --registry=https://registry.npmjs.org
npm view @apetown/cli name version --registry=https://registry.npmjs.org
npm view apetown-kit name version --registry=https://registry.npmjs.org
```

Only an explicit registry E404 is evidence of absence (not a guarantee of claimability; names may be reserved or restricted). For a scoped name, confirm scope ownership and permission. If a package exists, confirm that the owner has publish rights; otherwise choose a verified fallback. DNS errors, timeouts, and empty search results are not evidence of availability. The supplied manifest uses `apetown` as a private, local-only staging name because registry verification was blocked. Do not remove `private: true` until the checks and owner approval are complete. Update name and README commands if using a fallback. The binary stays `apetown` with `arpe` as a one-release alias.

Initial proposed version: 0.1.0. Bump patch for compatible fixes, minor for compatible features, major for breaking changes after 1.0; during 0.x, use a minor bump for breaking changes. Announce removal of the alias and treat it as breaking. Never reuse a published version, even after unpublishing. Commit the manifest, README, and all reviewed changes before exporting; do not put tokens in tracked files.

## 2. Export and inspect

Use a Bash shell (including Git Bash on Windows) from the clean private repository after committing the verified name and version. Remove `private: true` only in the approved release commit.

```sh
set -euo pipefail
test -z "$(git status --porcelain)"
release=$(mktemp -d)
trap 'rm -rf -- "$release"' EXIT
git archive HEAD | tar -xf - -C "$release"
cd "$release"
node scripts/pack-check.mjs
node --test test/npx-install.test.mjs
npm pack --ignore-scripts
# Inspect the actual tarball (only one .tgz should exist).
tar -tzf ./*.tgz
```

Review every shipped file for private information, credentials and licensing. The pack check enforces exact paths and scans common secret signatures; it cannot prove that arbitrary secrets are absent. The test requires network access to GitHub if Bun is not already installed. Run the same checks in Windows PowerShell from the project checkout (Node 18+):

```powershell
cd C:/Code/arpe
node scripts/pack-check.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node --test test/npx-install.test.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
```

Also run `powershell -NoProfile -ExecutionPolicy Bypass -File test/clean-install.ps1`, test `bunx` and plain Node 18, and test with and without preinstalled Bun. Do not publish if any mandatory verification fails.

## 3. Publish

In the same clean export, after review, remove the inspected local tarball (not needed for publication), authenticate with npm and satisfy its 2FA requirements. Do not include credentials in the export.

```sh
rm -- ./*.tgz
npm publish --access public --ignore-scripts
```

Verify with `npm view <verified-name> version` and smoke-test the published `npx` and `bunx` commands in a disposable user environment. No `git push` or public repository is required.

## 4. Rollback

Within 72 hours of publishing, request removal of the affected version using `npm unpublish <verified-name>@<version>` (subject to npm's unpublish policy, including dependent restrictions). For the only version, npm may require `npm unpublish <verified-name> --force`; this removes the whole package, so use only with explicit owner approval. If removal is denied, use `npm deprecate <verified-name>@<version> "Do not use; install the corrected release"` and publish a corrected version. Unpublishing does not erase downloaded copies; rotate exposed credentials immediately. npm blocks reuse of a published version and may block publishing under the same name for 24 hours. See https://docs.npmjs.com/policies/unpublish and https://docs.npmjs.com/unpublishing-packages-from-the-registry/.
