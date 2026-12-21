/**
 * Keep contributor procedures separate from package author and recipient guides.
 *
 * @file
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { docPages } from "../site/registry.mjs";

test("Contributing owns bridge maintenance under the two-workflow navigation", () => {
	assert.deepEqual([...new Set(docPages.map(page => page.group))],
		["Start", "Build and publish", "Use a package", "Verified data types", "Concepts", "Reference", "Contributing"]);
	assert.deepEqual(docPages.filter(page => page.group === "Contributing").map(page => [page.route, page.source]), [
		["/docs/contributing/", "CONTRIBUTING.md"]
		, ["/docs/contributing/documentation/", "site/README.md"]
		, ["/docs/contributing/demos/", "demos/README.md"]
		, ["/docs/contributing/testing/", "docs/contributing/testing.md"]
		, ["/docs/contributing/release-pipeline/", "src/release/README.md"]
		, ["/docs/contributing/author-toolchain/", "docs/contributing/author-toolchain.md"]
		, ["/docs/contributing/cross-language-authoring/", "docs/architecture/cross-language-authoring.md"]
		, ["/docs/contributing/sandbox-release/", "docs/contributing/sandbox-release.md"]
		, ["/docs/contributing/production-release/", "docs/contributing/production-release.md"]
		, ["/docs/contributing/github-pages/", "docs/contributing/github-pages.md"]
	]);
	assert.deepEqual(docPages.filter(page => page.group === "Start" && !page.legacy).map(page => page.route),
		["/docs/", "/roadmap/"]);
	assert.equal(docPages.filter(page => !page.legacy).length, 70);
	assert.ok(docPages.filter(page => page.group === "Contributing").every(page => !page.legacy));
});

test("maintainer builds and acceptance checks have one contributor destination", async () => {
	const testing = await readFile("docs/contributing/testing.md", "utf8");
	for(const heading of [
		"Build the example artifacts as a maintainer"
		, "Managed packages"
		, "Native PHP package"
		, "WASI package", "Author acceptance", "JavaScript and browser acceptance"
		, "Consumer acceptance", "Release tooling checks"
	]) assert.ok(testing.includes(`## ${heading}\n`), heading);
	for(const command of [
		"check-lean-author-tutorial.mjs"
		, "check-component-browser-consumer.mjs"
		, "test:consumer:native"
		, "test:consumer:managed"
		, "test:php-release"
		, "test:release-rehearsal"
		, "test:release-authorization"
		, "test:publication-attestation"
		, "test:registry-transaction"
		, "tests/npm-registry-adapter.test.mjs"
		, "test:release-receipt"
	]) assert.ok(testing.includes(command), command);
	for(const page of docPages.filter(page => page.consumerIds?.length))
	{
		const source = await readFile(page.source, "utf8");
		assert.match(source, /contributing\/testing\.md#/u, `${page.id}: contributor checks are linked`);
		assert.doesNotMatch(source, /npm run (?:acceptance:docs:|test:consumer:)/u,
			`${page.id}: checkout-only runners stay in Contributing`);
	}
});

test("Publishing retains operational checks and links contributor-owned policy and deployment", async () => {
	const [overview, sandbox, production, pipeline] = await Promise.all([
		"docs/publishing.md"
		, "docs/contributing/sandbox-release.md"
		, "docs/contributing/production-release.md"
		, "src/release/README.md"
	].map(file => readFile(file, "utf8")));
	assert.ok(overview.includes("contributing/github-pages.md"));
	assert.ok(overview.includes("publish/nix.md"), "Signed Nix packages remain in Publishing");
	assert.ok(sandbox.includes("npm run release:rehearse"));
	assert.ok(sandbox.includes("testing.md#release-tooling-checks"));
	assert.doesNotMatch(sandbox, /npm run test:release-/u);
	for(const command of ["deployment:check", "verify:release-authorization", "verify:release-receipt"])
		assert.ok(production.includes(`npm run ${command}`), command);
	assert.ok(production.includes("release/README.md#project-release-approval-policy"));
	for(const role of ["release owner", "runtime owner", "security owner"])
		assert.ok(pipeline.toLowerCase().includes(role), role);
	assert.ok(pipeline.includes("createCliHandlers"));
	for(const page of docPages.filter(page => page.group === "Build and publish" && !page.legacy))
	{
		assert.doesNotMatch(await readFile(page.source, "utf8"), /npm run test:(?:consumer:|php-release)/u,
			`${page.id}: repository-wide fixture checks link to Contributing`);
	}
});

test("release documentation distinguishes author publication from universal project approvals", async () => {
	const pipeline = await readFile("src/release/README.md", "utf8");
	const publication = pipeline.split("### Publication and receipts\n")[1].split("## Release invariants\n")[0];
	assert.match(publication, /Ordinary component publications use version-two `lean-bridge\.cli\.json`/);
	assert.match(publication, /do not require the project's deployment-profile approvals or `LEAN_BRIDGE_NPM_PRODUCTION_OPT_IN`/);
	assert.match(publication, /Universal version-one releases retain the project deployment-profile gate/);
	const policy = pipeline.split("## Project release approval policy\n")[1].split("## Publisher signer integration\n")[0];
	assert.match(policy, /governs Lean Bridge's universal project releases/);
	assert.match(policy, /Ordinary component authors publish under their own registry and signing authority/);
});

test("contributor acceptance documents checkout setup and the current exact-integer results", async () => {
	const testing = await readFile("docs/contributing/testing.md", "utf8");
	assert.ok(testing.includes("author-toolchain.md#install-the-local-cli"));
	assert.match(testing, /numeric-boundary-diagnostic\.json` records successful addition/);
	assert.match(testing, /above `2\^4096`/);
	assert.doesNotMatch(testing, /records the current runtime failure/);
});

test("callback checked-record maintenance documents every hosted lane and archive gate", async () => {
	const testing = await readFile("docs/contributing/testing.md", "utf8");
	for(const command of [
		"run-callback-checked-record-browser-ci.sh"
		, "run-callback-checked-record-native-ci.sh"
		, "run-callback-checked-record-perl-ci.sh"
		, "run-callback-checked-record-languages-ci.sh"
		, "run-callback-checked-record-remaining-ci.sh"
		, "archive-callback-checked-record-evidence.mjs"
		, "promote-callback-checked-record-evidence.mjs"
	]) assert.ok(testing.includes(command), command);
	assert.ok(testing.includes("Replace `languages` with `browser`, `native`, `perl`, `dotnet`, `jvm`,"));
	assert.ok(testing.includes("`php-native` or `wit-wasi` for the matching artifact."));
	assert.match(testing, /promotion command\nruns only after all eight archives exist/u);
});
