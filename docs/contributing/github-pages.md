# Publish the documentation and demos

The Pages workflow deploys `build/github-pages/`. SMGen renders ordinary HTML pages. Only the interactive demos load React. The directory contains documentation, the algorithm workbenches, their Lean sources, compiled browser runtimes, and proof receipts. It does not contain a registry release candidate or registry credentials.

## Write a guide

Start with the reader's next decision. Put the command or example beside the decision, and link to the reference for per-language evidence. Update generated content through its source in `site/reference/` or `scripts/generate-type-docs.mjs`, then run `npm run docs:reference:write`.

`npm run site:test` reports every paragraph of 150 words or more with its source file and line. Markdown line wraps count as spaces. Use a blank line between ideas, a list for alternatives, or a table for comparisons. The check counts visible prose, including link labels and inline code, but excludes fenced code and tables.

## Build for the deployment path

Use Node 22.23.2 to match the Pages workflow. The site scripts require Node 22.22.0 or newer. Run commands from the repository root.

Install PHP 8.1 or newer with YAML and XMLWriter, Pandoc, Bash, and GNU findutils. Chromium renders a social preview image for each public page. Use a full Git history for guide dates in the sitemap and RSS feed. Pages fetches commit and tree metadata without historical blobs.

```sh
npm ci --ignore-scripts
npm --prefix site-smgen ci --ignore-scripts
npm --prefix integrations/vite ci --ignore-scripts
npx playwright install chromium
export $(node site/deployment-env.mjs)
npm run site:typecheck
npm run site:test
npm run bootstrap
npm run test:docs
npm run test:docs:proof
npm run demos:verify
git diff --exit-code -- demos
npm run site:check
```

The base path must match the deployed URL. [`site/deployment.mjs`](../../site/deployment.mjs) holds the published origin and base. The Pages workflow builds with that base, and canonical links, the sitemap, and social cards use that origin. To move the site, change only that file. Use `/` for a custom domain or another domain-root deployment. A custom domain also needs a DNS `CNAME` record that points to `<owner>.github.io` and the domain entered in the repository's Pages settings. Set the value before building, then test that same artifact.

On the published origin, every page loads the Google Tag Manager container named in [`site/analytics.mjs`](../../site/analytics.mjs). Previews and test servers run on other origins, so they never load it.

`test:docs:proof` checks the tutorial theorem with the pinned Lean compiler, confirms that it has no axioms, and rejects both a changed implementation and a `sorry` proof. It does not build a package or modify the tutorial fixture.

`demos:verify` rebuilds the Lean demos, runs their runtime tests and benchmark assertions, and assembles the site. The diff check catches generated demo files that no longer match the committed sources. Inspect and review those changes; do not discard them to make the check pass. Run `npm run site:check` against that same output to check search, discovery files, and the interactive workbenches.

For documentation-only edits, `npm run demos:site` rebuilds the documentation and assembles the deployment directory without recompiling Lean.

Builds write generated directories and may download toolchains or dependencies. They do not deploy to Pages. The assembler stages a complete artifact before replacing the previous `build/github-pages/` directory.

## Preview the exact artifact

Serve the assembled directory with its recorded base path:

```sh
node --input-type=module <<'JS'
import { readFile } from 'node:fs/promises';
import { startSiteServer } from './site/serve.mjs';
const identity = JSON.parse(await readFile('build/github-pages/build-identity.json', 'utf8'));
const server = await startSiteServer({
  root: 'build/github-pages',
  base: identity.siteBase
});
console.log(server.url);
JS
```

Open the printed loopback URL. Stop the preview with Ctrl+C. This serves the built files with the correct JavaScript, Lean, and Wasm content types. It also serves the built 404 page for missing routes.

`npm run site:dev` starts the React workbench development server. For documentation edits, rebuild with `npm run demos:site` and refresh the static preview.

## Run the browser checks

Install the browsers and run both suites against the assembled output:

```sh
npx playwright install --with-deps chromium firefox webkit
DEMO_BROWSERS=chromium,firefox,webkit npm run demos:browser
SITE_BROWSERS=chromium,firefox,webkit npm run site:browser
```

The first suite checks the algorithm pages, live runtimes, proof controls, layouts, and benchmark lifecycle. The second checks the documentation shell, routes, search, links, mobile reading layouts, and React workbench lifecycle. Reports and screenshots go under `build/demo-browser-audit/`, `build/react-site-audit/`, and `build/documentation-site-audit/`.

Inspect `build/github-pages/build-identity.json` for the source revision, base path, route map, and recorded file hashes. Keep it with the workflow logs when investigating a deployment. It is an unsigned artifact inventory; the workflow run identifies who built and deployed it.

## Preserve the checked artifact

After reviewing and committing the source changes, rebuild and check that revision. Package the checked directory without rebuilding it again:

```sh
npm run demos:archive
```

The command requires a clean source identity matching `HEAD`. It checks every recorded file, rejects missing or extra files and symbolic links, and creates `build/pages-artifact/artifact.tar`. The companion `pages-artifact.json` records the revision, deployment base, file count, build-identity hash, and archive hash. Existing output directories are rejected. Use `-- --output build/another-pages-artifact` to retain a separate handoff.

The tar contains the exact inventory, including `.nojekyll` and React navigation-data files. The pinned `upload-pages-artifact@v4` action excludes hidden files, so this workflow uploads our checked tar with `upload-artifact@v4` instead. This uses the same single-tar transport as the [pinned Pages upload action](https://github.com/actions/upload-pages-artifact/blob/v4/action.yml).

## Review the deployment workflow

The [Pages workflow](../../.github/workflows/demos-pages.yml) runs on pull requests, pushes to `master`, and manual dispatches. Its summary lists each check as passed, failed, or blocked. Independent checks continue after a failure. If the site fails to build, checks that need the assembled files are blocked. Packaging requires every check to pass.

Changes confined to `site/`, `site-smgen/`, `demos/`, `integrations/vite/`, `scripts/build-demos-site.mjs`, and documentation Markdown outside `docs/evidence/` skip the repository-wide core, downstream consumer, reproducibility, and performance suites. Pages still runs site lint, Vite integration tests, type table checks, proof checks, and browser tests. Topic-specific workflows can still run.

A library change, an evidence update, or an unrecognized path brings back the full applicable suites. Tags and manual runs keep their existing coverage. For changes larger than 300 paths, `site/ci-scope.mjs` compares the full Git diff with the workflows GitHub started. If a required workflow is missing, split the change before publishing.

Wasm reuse has a narrower rule. For guide Markdown, styles, layout templates, and selected documentation browser tests, CI compares the checkout with a successful Pages run on `master`. If only [allowlisted files](../../scripts/pages-demo-scope.mjs) changed since that ancestor, it reuses the identical committed Wasm and adapters. Lean still checks every proof and test and regenerates the receipts. Both paths check runtime behavior, generated files, and the assembled site in Chromium, Firefox, and WebKit.

The separate **Demo benchmarks** workflow measures the committed packages when a pull request or a push to `master` changes the demos or the benchmark workflow. Run `node demos/check-benchmarks.mjs` to reproduce those checks locally. A timing regression fails that workflow without blocking Pages. Pages still checks benchmark behavior and enforces the page size limits.

Any other change or an unavailable baseline triggers the full build. Use a manual dispatch to force recompilation, or run `npm run demos:verify` locally.

Pull requests run the checks, package the site locally, and upload audit reports, but do not upload or deploy a Pages artifact. Non-pull-request runs upload the checked tar as `github-pages`, then a separate job deploys it to the `github-pages` environment. A manual dispatch can select a ref, so review that ref before starting a deployment.

Configure the repository's Pages publishing source as GitHub Actions and apply the intended protection rules to the `github-pages` environment, following [GitHub's custom-workflow setup](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). The deployment job requests `pages: write` and `id-token: write`; the build job has read-only repository contents access. The workflow reports the deployed page URL after completion.

This repository allows only `master` to deploy to `github-pages` and requires approval by `seanmorris`. When the build passes, download that run's `github-pages` and `demo-browser-audit` artifacts. Check the tar against `pages-artifact.json`, restore it into a separate directory, and verify its recorded file hashes before approving the waiting deployment job. Approval deploys the existing uploaded artifact; it does not rebuild the site.

If a check fails, inspect the uploaded audit artifacts and fix the source or generated output. Do not publish a different locally assembled directory to bypass the failed run.

## Check search visibility after deployment

1. Compare the deployed `build-identity.json` with the approved artifact. Check that `sitemap.xml` returns XML and lists the public URLs under `/lean-bridge/`, excluding retired pages.
2. Inspect the homepage, a consumer guide, and a demo with JavaScript disabled. Check the page title, description, canonical URL, social image, and links. The demo should show its code, caller, and proof before the interactive checker starts.
3. Run Lighthouse in mobile mode on the same three pages. Compare the reports with the previous release, especially layout shifts on guides and main-thread work on demos. Local runs measure the build, not the production network.
4. For a new property or a changed sitemap URL, submit the sitemap in Google Search Console and Bing Webmaster Tools using the site owner's verified accounts. Check crawl errors and indexing reports after the crawlers revisit the site.

## Retain a rollback

The workflow retains `github-pages` and `demo-browser-audit` for 30 days. Before replacing a live site, download the previous successful run's artifacts and record its run ID, source revision, archive hash, and deployed build identity. Keep that backup separately from the new candidate. A rebuild of an old commit is a new artifact and needs its own checks.

For an approved rollback within the retained run's lifetime, re-run only its `deploy` job, which consumes that run's existing `github-pages` artifact. Do not re-run its build job. Confirm the restored site's `build-identity.json` and runtime hashes against the retained record. GitHub documents [re-running a specific job](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs#re-running-a-specific-job); expired artifacts require a separately reviewed restore or rebuild.

For a first deployment, record that no previous live artifact exists. A locally tested fallback can be retained, but it must not be described as the previously deployed site. Deployment and rollback both require operator approval.

## Keep website and package authority separate

The Pages workflow publishes documentation and runnable examples. It does not execute the npm publisher, obtain `NPM_TOKEN`, or satisfy the [production package-release approvals](production-release.md#review-a-production-release).

Changes to routes and Markdown require a site rebuild. Changes to Lean sources require the proof-checking demo build before assembly. The assembler checks the copied source hashes against each demo's proof receipt and rejects a mismatch.
