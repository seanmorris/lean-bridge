/**
 * Keep the complete Core contract bounded without truncating its evidence checks.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { canonicalJson, sha256 } from "../../src/capsule/node.mjs";
import {
	collectCoreContractTestPaths, collectRepositoryTestPaths
	, coreContractCostManifest, coreContractCosts, coreContractCostsPath
	, coreContractCostsSha256, coreContractPartition, coreContractPinnedFiles
	, coreContractSerialPath, coreContractShardConcurrency
	, coreContractShardLabels, coreContractShardManifest, coreContractShardPlan
	, planCostBalancedShards
	, verifyCoreContractShardManifests
} from "../../scripts/core-contract-shards.mjs";
import {
	coreContractToolchainPlan, coreContractToolchainTests
} from "../../scripts/core-contract-toolchains.mjs";
import { classifyRepositoryTest } from "../../src/adoption/test-profiles.mjs";

const assertCoreQualityBudget = source => {
	const timeouts = [...source.matchAll(/^\s+timeout-minutes:\s*(\d+)\s*$/gmu)]
		.map(match => Number(match[1]));
	assert.deepEqual(timeouts, [30, 90, 360, 10]
		, "Static, type-surface, contract-shard, and aggregate jobs retain explicit bounds");
	assert.match(source
		, /strategy:\n {6}fail-fast: false\n(?: {6}#[^\n]*\n){3} {6}max-parallel: 12\n {6}matrix:\n {8}shard: \[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12\]/u
		, "Core must run its complete twelve-shard matrix concurrently and without cancelling siblings");
	assert.match(source, /name: Contract shard \$\{\{ matrix\.shard \}\}\/12/u
		, "Every shard must expose its fixed denominator in the hosted job name");
	assert.equal([...source.matchAll(/^\s+npm run env:check:core\s*$/gmu)].length, 1
		, "Core inventory must execute exactly once");
	assert.equal([...source.matchAll(/^\s+npm run lint\s*$/gmu)].length, 1
		, "Core lint must execute exactly once");
	assert.equal([...source.matchAll(/^\s+npm run typecheck\s*$/gmu)].length, 1
		, "Core checked JavaScript must execute exactly once");
	assert.equal([...source.matchAll(/^\s+bash scripts\/run-test-profile\.sh contract \\\n\s+--shard "\$\{\{ matrix\.shard \}\}\/12" \\\n\s+--shard-manifest "build\/core-shards\/core-shard-\$\{\{ matrix\.shard \}\}\.json"\s*$/gmu)].length, 1
		, "Every matrix cell must execute its exact contract shard");
	assert.doesNotMatch(source, /^\s+npm run check:core\s*$/mu
		, "Static checks and contract shards must not be recombined in one timed job");
	assert.match(source
		, / {2}contract:\n {4}name: Contract shard \$\{\{ matrix\.shard \}\}\/12\n {4}needs: \[static, type_surface\]\n/u
		, "History-heavy contract shards must wait for static and shared evidence gates");
	assert.equal([...source.matchAll(/^\s+fetch-depth:\s*0\s*$/gmu)].length, 1
		, "Only contract shards may retain all producer history");
	assert.equal([...source.matchAll(/^\s+fetch-depth:\s*1\s*$/gmu)].length, 3
		, "Static, type-surface, and aggregate jobs must read only the exact current tree");
	const staticJob = source.slice(source.indexOf("\n  static:\n")
		, source.indexOf("\n  type_surface:\n"));
	const typeSurfaceJob = source.slice(source.indexOf("\n  type_surface:\n")
		, source.indexOf("\n  contract:\n"));
	const contractJob = source.slice(source.indexOf("\n  contract:\n")
		, source.indexOf("\n  quality:\n"));
	assert.match(staticJob, /fetch-depth: 1/u
		, "Static analysis must not download historical evidence producers");
	assert.doesNotMatch(staticJob, /fetch-depth: 0/u);
	const staticSparse = /sparse-checkout: \|\n((?: {12}\S+\n)+)/u.exec(
		staticJob);
	assert.ok(staticSparse, "Static analysis must declare its complete source roots");
	assert.deepEqual(staticSparse[1].trim().split("\n").map(line => line.trim()), [
		".github"
		, "acceptance"
		, "config"
		, "containers"
		, "demos"
		, "integrations"
		, "nix"
		, "notices"
		, "patches"
		, "poc"
		, "schema"
		, "scripts"
		, "site"
		, "site-smgen"
		, "src"
		, "tests"
	], "Static analysis must omit only the retained documentation payload tree");
	assert.match(staticJob, /sparse-checkout-cone-mode: true/u);
	assert.doesNotMatch(staticJob, /^\s+filter:/mu
		, "Checkout must derive blob:none from the sparse source roots");
	assert.match(typeSurfaceJob, /fetch-depth: 1/u);
	assert.match(typeSurfaceJob
		, / {2}type_surface:\n {4}name: Type-surface evidence authentication\n {4}needs: static\n/u
		, "Corpus authentication must wait for the cheap static gate");
	assert.match(typeSurfaceJob
		, /create-core-type-surface-evidence-receipt\.mjs \\\n\s+--receipt build\/core-type-surface\/receipt\.json \\\n\s+--manifest build\/core-type-surface\/materialization\.json \\\n\s+--commit "\$\{\{ github\.sha \}\}"/u
		, "One prerequisite job must authenticate the complete type-surface corpus");
	assert.match(typeSurfaceJob, /name: core-type-surface-\$\{\{ github\.sha \}\}/u);
	const evidenceBaseline = [
		"/*", "!/*/", "/.github/", "/acceptance/", "/config/"
		, "/containers/"
		, "/demos/"
		, "/integrations/adoption/"
		, "/integrations/guarantees/"
		, "/nix/"
		, "/notices/"
		, "/patches/"
		, "/poc/", "/schema/", "/scripts/", "/site/"
		, "/site-smgen/.smgen.yaml"
		, "/site-smgen/README.md"
		, "/site-smgen/templates/gallery.php"
		, "/src/", "/tests/"
		, "/docs/", "!/docs/evidence/*", "/docs/evidence/*.json"
		, "/docs/evidence/*.md", "/docs/evidence/*.xml"
		, "/docs/evidence/*/index.json"
	];
	const typeSurfaceSparse = /sparse-checkout: \|\n((?: {12}\S+\n)+)/u.exec(
		typeSurfaceJob);
	assert.ok(typeSurfaceSparse);
	assert.deepEqual(typeSurfaceSparse[1].trim().split("\n")
		.map(line => line.trim()), evidenceBaseline);
	const contractSparse = /sparse-checkout: \|\n((?: {12}\S+\n)+)/u.exec(
		contractJob);
	assert.ok(contractSparse
		, "Contract shards must declare the common evidence baseline");
	assert.deepEqual(contractSparse[1].trim().split("\n").map(line => line.trim())
		, evidenceBaseline
		, "Evidence baselines must retain source, docs, root records, and every archive index");
	assert.match(contractJob, /fetch-depth: 0/u);
	assert.match(contractJob, /sparse-checkout-cone-mode: false/u);
	assert.doesNotMatch(contractJob, /^\s+filter:/mu
		, "Contract checkout must derive blob:none from non-cone sparse patterns");
	assert.equal([...contractJob.matchAll(/^\s+node scripts\/materialize-core-contract-evidence\.mjs \\\n\s+--shard "\$\{\{ matrix\.shard \}\}\/12" \\\n\s+--manifest "build\/core-evidence\/core-shard-\$\{\{ matrix\.shard \}\}-evidence\.json" \\\n\s+--type-surface-receipt build\/core-type-surface\/receipt\.json\s*$/gmu)].length, 1
		, "Every shard must materialize and record its exact retained evidence closure");
	assert.match(contractJob
		, /LEAN_BRIDGE_TYPE_SURFACE_EVIDENCE_RECEIPT: \$\{\{ github\.workspace \}\}\/build\/core-type-surface\/receipt\.json/u);
	assert.equal([...contractJob.matchAll(/^\s+node scripts\/core-contract-toolchains\.mjs \\\n\s+--shard "\$\{\{ matrix\.shard \}\}\/12" \\\n\s+--github-output "\$GITHUB_OUTPUT"\s*$/gmu)].length, 1
		, "Every shard must derive compiler prerequisites from its selected files");
	assert.equal([...contractJob.matchAll(/^\s+if: steps\.core-toolchains\.outputs\.component == 'true'\s*$/gmu)].length, 4
		, "Only the selected shard may restore tools, install prerequisites, bootstrap and build the runtime");
	assert.equal([...contractJob.matchAll(/^\s+run: bash scripts\/bootstrap-toolchains\.sh\s*$/gmu)].length, 1);
	assert.equal([...contractJob.matchAll(/^\s+run: bash scripts\/build-lean-link-spike\.sh\s*$/gmu)].length, 1);
	assert.equal([...contractJob.matchAll(/^\s+if: steps\.core-toolchains\.outputs\.component != 'true'\s*$/gmu)].length, 1
		, "Other shards retain the lightweight GMP-only prerequisite path");
	assert.doesNotMatch(contractJob, /matrix\.shard\s*==/u
		, "Toolchain requirements must follow files, not matrix positions");
	const wasmRestore = contractJob.indexOf("- name: Restore pinned wasm-tools");
	const componentRestore = contractJob.indexOf(
		"- name: Restore pinned component-build toolchains when selected tests require them");
	assert.ok(wasmRestore >= 0 && wasmRestore < componentRestore
		, "The shared wasm-tools cache must be restored before the selected component closure");
	const componentCache = contractJob.slice(componentRestore, contractJob.indexOf(
		"- name: Install component-build OS prerequisites when selected tests require them"
		, componentRestore));
	assert.match(componentCache, /core-component-toolchain-v2-/u);
	assert.doesNotMatch(componentCache, /\.toolchains\/downloads/u
		, "The component cache must not overlap the shared wasm-tools download cache");
	const aggregate = source.slice(source.indexOf("\n  quality:\n"));
	assert.match(aggregate, /fetch-depth: 1\n {10}persist-credentials: false\n {10}sparse-checkout: \|\n {12}scripts\n {12}src\n {12}tests\n {10}sparse-checkout-cone-mode: true\n/u
		, "The aggregate needs the complete test tree and verifier source, not retained evidence");
	assert.equal([...source.matchAll(/^\s+sparse-checkout: \|\s*$/gmu)].length, 4
		, "Static, type-surface, contract, and aggregate jobs must all bound materialization");
	assert.equal([...source.matchAll(/^\s+sparse-checkout-cone-mode: true\s*$/gmu)].length, 2);
	assert.equal([...source.matchAll(/^\s+sparse-checkout-cone-mode: false\s*$/gmu)].length, 2);
	assert.doesNotMatch(aggregate, /^\s+filter:/mu
		, "Use checkout's sparse blob filter without overriding it");
	assert.equal([...source.matchAll(/^\s+persist-credentials:\s*false\s*$/gmu)].length, 4
		, "No checkout may persist credentials");
	assert.equal([...source.matchAll(/^\s+- name: Free hosted runner disk for the evidence checkout\s*$/gmu)].length, 2
		, "Both archive-heavy jobs must remove only reviewed unused hosted SDKs");
	assert.equal([...source.matchAll(/^\s+sudo rm -rf \/usr\/share\/dotnet \/usr\/local\/lib\/android \/opt\/ghc \/usr\/local\/\.ghcup \/opt\/hostedtoolcache\/CodeQL\s*$/gmu)].length, 2
		, "Both archive-heavy jobs must reclaim the same bounded SDK roots");
	assert.equal([...source.matchAll(/^\s+- name: Report disk after the evidence baseline checkout\s*$/gmu)].length, 1);
	assert.match(source, /- name: Report disk after the evidence baseline checkout\n {8}run: df -h \/ "\$GITHUB_WORKSPACE"/u);
	assert.equal([...source.matchAll(/^\s+- name: Report disk after shard evidence materialization\s*$/gmu)].length, 1);
	assert.match(source, /- name: Report disk after shard evidence materialization\n {8}run: df -h \/ "\$GITHUB_WORKSPACE"/u);
	assert.equal([...source.matchAll(/^\s+- name: Report disk and memory after the shard\s*$/gmu)].length, 1);
	assert.match(source, /- name: Report disk and memory after the shard\n {8}if: always\(\)\n {8}run: \|\n {10}df -h \/ "\$RUNNER_TEMP" "\$GITHUB_WORKSPACE"\n {10}free -m/u
		, "Core must retain terminal disk and memory diagnostics even when a shard fails");
	assert.match(source, /if: always\(\)\n {8}uses: actions\/upload-artifact@v7/u);
	assert.equal([...source.matchAll(/^\s+if-no-files-found: error\s*$/gmu)].length, 2);
	assert.equal([...source.matchAll(/^\s+overwrite: true\s*$/gmu)].length, 2);
	assert.match(source
		, /build\/core-shards\/core-shard-\$\{\{ matrix\.shard \}\}\.json\n {12}build\/core-evidence\/core-shard-\$\{\{ matrix\.shard \}\}-evidence\.json/u
		, "Failure artifacts must preserve both execution and evidence manifests");
	assert.match(source, /uses: actions\/download-artifact@v8/u);
	assert.match(source, /pattern: core-shard-\*-\$\{\{ github\.sha \}\}/u);
	assert.match(source, /merge-multiple: true/u);
	assert.equal([...source.matchAll(/^\s+run: node scripts\/check-core-contract-shards\.mjs build\/core-shards\s*$/gmu)].length, 1
		, "The aggregate must authenticate shard closure before accepting results");
	assert.ok(source.includes("  quality:\n    name: ${{ github.event_name == 'workflow_dispatch' && inputs.shard && inputs.shard != 'full' && 'Diagnostic only (no Core qualification)' || 'quality' }}\n"
		+ "    if: always() && (github.event_name != 'workflow_dispatch' || inputs.shard == 'full' || !inputs.shard)\n"
		+ "    needs: [static, type_surface, contract]")
		, "The stable quality check must aggregate static, shared evidence, and every matrix result");
	assert.match(source, /STATIC_RESULT: \$\{\{ needs\.static\.result \}\}/u);
	assert.match(source, /TYPE_SURFACE_RESULT: \$\{\{ needs\.type_surface\.result \}\}/u);
	assert.match(source, /CONTRACT_RESULT: \$\{\{ needs\.contract\.result \}\}/u);
	assert.equal([...source.matchAll(/^\s+test "\$STATIC_RESULT" = success\s*$/gmu)].length, 1);
	assert.equal([...source.matchAll(/^\s+test "\$TYPE_SURFACE_RESULT" = success\s*$/gmu)].length, 1);
	assert.equal([...source.matchAll(/^\s+test "\$CONTRACT_RESULT" = success\s*$/gmu)].length, 1);
	assert.ok(!/^\s+continue-on-error:\s*true\s*$/mu.test(source), "Core quality failures must remain fatal");
	assert.match(contractJob, /run: \|\n {10}source scripts\/env\.sh\n {10}# Sample memory every 30 s so a lost runner still names its largest processes\.\n {10}\(\n {12}while sleep 30; do\n {14}echo "core-memory \$\(date -u \+%H:%M:%SZ\)"\n {14}free -m\n {14}ps -eo pid,rss,etime,args --sort=-rss \| head -n 6 \| cut -c1-200\n {12}done\n {10}\) &\n {10}memory_sampler=\$!\n {10}trap 'kill "\$memory_sampler" 2>\/dev\/null \|\| true' EXIT\n {10}bash scripts\/run-test-profile\.sh contract \\\n/u
		, "Every shard must sample memory in the background and stop the sampler without changing the shard status");
	assert.equal([...source.matchAll(/^\s+trap /gmu)].length, 1
		, "Only the shard step may install an exit trap");
};

const assertCoreProcessBudget = (source, shards) => {
	assert.equal([...source.matchAll(/requested === "contract" && process\.env\.CI === "true"/gu)].length, 1
		, "Only the hosted Core profile must use the resource bound");
	assert.match(source
		, /const hostedCoreConcurrency\s*= `--test-concurrency=\$\{manifest\?\.costs\.concurrency \?\? 2\}`;/u
		, "Hosted Core concurrency must come from the authenticated shard manifest");
	assert.doesNotMatch(source, /shard === "4\/12"/u
		, "The runner must not carry a second, unauthenticated shard-capacity rule");
	assert.match(source, /arguments_\.length !== 4 \|\| arguments_\[0\] !== "--shard"/u);
	assert.match(source, /arguments_\[2\] !== "--shard-manifest" \|\| requested !== "contract"/u
		, "Only the complete contract profile may emit a shard manifest");
	assert.match(source, /const manifest = shard \? coreContractShardManifest\(complete, shard\) : null/u);
	assert.match(source, /const selected = manifest\?\.selection\.files \?\? complete/u
		, "The runner must execute the exact authenticated selection");
	assert.match(source, /await writeFile\(shardManifestPath, canonicalJson\(manifest\)\)/u);
	assert.match(shards, /export const coreContractShardCount = 12;/u);
	assert.match(shards, /export const coreContractPartition = "capacity-balanced-lpt-v2";/u);
	assert.match(shards
		, /loads\[candidate\] \* capacities\[index\]\n\t\t\t\t< loads\[index\] \* capacities\[candidate\]/u
		, "Placement must compare work per authenticated worker capacity");
	assert.match(shards
		, /label === "4\/12" \? 1 : 2/u
		, "Only shard 4 may use one worker");
	assert.match(shards
		, /"4\/12": Object\.freeze\(\[coreContractSerialPath\]\)/u
		, "The serial-only root must remain pinned to the serial shard");
	assert.match(shards, /export const coreContractCostManifest = deepFreeze\(JSON\.parse\(costSource\)\);/u
		, "The authenticated cost manifest must be deeply immutable");
	assert.match(shards, /assert\.deepEqual\(files\.toSorted\(\), paths\)/u
		, "The aggregate must require a disjoint full-file union");
	assert.equal([...source.matchAll(/"--max-old-space-size=4096"/gu)].length, 1
		, "Each hosted Core process must have a visible 4 GiB heap failure bound");
	assert.match(source, /const childEnvironment = boundedHostedCore \? \{\n\t\.\.\.process\.env\n\t, NODE_OPTIONS:/u
		, "Hosted Core must bound only the hosted contract environment");
	assert.match(source, /NODE_OPTIONS: \[process\.env\.NODE_OPTIONS, "--max-old-space-size=4096"\]\s*\.filter\(Boolean\)\.join\(" "\)/u
		, "Hosted Core must preserve prior Node options and append its reviewed heap bound");
	assert.match(source, /"--test", \.\.\.boundedHostedCore \? \[hostedCoreConcurrency\] : \[\], \.\.\.selected\n\]/u
		, "Hosted Core must pass every explicitly selected shard file to Node");
	assert.match(source, /\], \{ cwd: root, env: childEnvironment, stdio: "inherit" \}\);/u
		, "Hosted Core must spawn the child with the bounded environment");
};

const checkedRecordEvidencePartitions = Object.freeze({
	"tests/checked-record-native-history.test.mjs": [
		"checked-record-native-host-tests.mjs"
		, "checked-record-native-host-history-tests.mjs"
		, "checked-record-native-fixture-tests.mjs"
		, "checked-record-native-installed-tests.mjs"
		, "checked-record-native-installed-history-tests.mjs"
	]
	, "tests/checked-record-native-archives.test.mjs": [
		"checked-record-python-archive-tests.mjs"
		, "checked-record-python-history-tests.mjs"
		, "checked-record-ruby-jvm-archive-tests.mjs"
		, "checked-record-ruby-jvm-history-tests.mjs"
		, "checked-record-remaining-hosts-archive-tests.mjs"
	]
	, "tests/checked-record-native-ci.test.mjs": [
		"checked-record-remaining-hosts-history-tests.mjs"
		, "checked-record-host-ci-report-tests.mjs"
		, "checked-record-host-ci-shell-tests.mjs"
		, "checked-record-native-promotion-tests.mjs"
	]
	, "tests/checked-record-perl-acceptance.test.mjs": [
		"checked-record-perl-source-tests.mjs"
		, "checked-record-perl-fixture-tests.mjs"
		, "checked-record-perl-history-tests.mjs"
		, "checked-record-perl-installed-source-tests.mjs"
		, "checked-record-perl-installed-tests.mjs"
		, "checked-record-perl-installed-history-tests.mjs"
	]
	, "tests/checked-record-browser-foundation.test.mjs": [
		"checked-record-browser-tests.mjs"
		, "checked-record-browser-installed-tests.mjs"
		, "checked-record-browser-history-tests.mjs"
		, "checked-record-browser-evidence-tests.mjs"
		, "checked-record-browser-archive-history-tests.mjs"
	]
	, "tests/checked-record-browser-ci.test.mjs": [
		"checked-record-browser-ci-tests.mjs"
		, "checked-record-browser-ci-shell-tests.mjs"
		, "checked-record-browser-ci-workflow-tests.mjs"
		, "checked-record-browser-ci-history-tests.mjs"
	]
	, "tests/checked-record-browser-promotion.test.mjs": [
		"checked-record-browser-promotion-tests.mjs"
		, "checked-record-browser-promotion-history-tests.mjs"
	]
	, "tests/checked-record-php-wasm-foundation.test.mjs": [
		"checked-record-php-wasm-tests.mjs"
		, "checked-record-php-wasm-caller-control-tests.mjs"
		, "checked-record-php-wasm-lean-tests.mjs"
		, "checked-record-php-wasm-reconcile-tests.mjs"
		, "checked-record-php-wasm-installed-tests.mjs"
	]
	, "tests/checked-record-value-index-php-wasm.test.mjs": [
		"checked-record-value-index-php-wasm-fixture-tests.mjs"
		, "checked-record-value-index-php-wasm-lean-tests.mjs"
		, "checked-record-value-index-php-wasm-installed-tests.mjs"
		, "checked-record-value-index-php-wasm-ci-report-tests.mjs"
		, "checked-record-value-index-php-wasm-ci-shell-tests.mjs"
		, "checked-record-value-index-php-wasm-ci-workflow-tests.mjs"
	]
	, "tests/checked-record-value-index-php-wasm-evidence.test.mjs": [
		"checked-record-value-index-php-wasm-source-history-tests.mjs"
		, "checked-record-value-index-php-wasm-evidence-tests.mjs"
	]
	, "tests/dependent-checked-record-php-wasm.test.mjs": [
		"dependent-checked-record-php-wasm-fixture-tests.mjs"
		, "dependent-checked-record-php-wasm-lean-tests.mjs"
		, "dependent-checked-record-php-wasm-installed-tests.mjs"
		, "dependent-checked-record-php-wasm-ci-report-tests.mjs"
		, "dependent-checked-record-php-wasm-ci-shell-tests.mjs"
		, "dependent-checked-record-php-wasm-ci-workflow-tests.mjs"
	]
	, "tests/checked-record-php-wasm-evidence-ci.test.mjs": [
		"checked-record-php-wasm-history-tests.mjs"
		, "checked-record-php-wasm-evidence-tests.mjs"
		, "checked-record-php-wasm-archive-history-tests.mjs"
		, "checked-record-php-wasm-ci-tests.mjs"
		, "checked-record-php-wasm-ci-shell-tests.mjs"
	]
	, "tests/checked-record-php-wasm-promotion.test.mjs": [
		"checked-record-php-wasm-ci-workflow-tests.mjs"
		, "checked-record-php-wasm-ci-history-tests.mjs"
		, "checked-record-php-wasm-promotion-tests.mjs"
		, "checked-record-php-wasm-promotion-history-tests.mjs"
	]
});

test("Core quality has bounded static, sharded contract, and aggregate gates", async () => {
	const source = await readFile(".github/workflows/quality.yml", "utf8");
	assertCoreQualityBudget(source);
	for(const [index, changed] of [
		source.replace("timeout-minutes: 360", "timeout-minutes: 90")
		, source.replace("shard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]", "shard: [1, 2, 3, 4, 5, 6]")
		, source.replace("shard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]", "shard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11]")
		, source.replace("${{ matrix.shard }}/12", "${{ matrix.shard }}/11")
		, source.replace("fail-fast: false", "fail-fast: true")
		, source.replace("max-parallel: 12", "max-parallel: 6")
		, source.replace("npm run env:check:core", "npm run lint")
		, source.replace("npm run typecheck", "npm run lint")
		, source.replace('--shard "${{ matrix.shard }}/12"'
			, '--test-name-pattern "${{ matrix.shard }}/12"')
		, source.replace("    needs: static\n    runs-on: ubuntu-24.04"
			, "    runs-on: ubuntu-24.04")
		, source.replace("fetch-depth: 0", "fetch-depth: 1")
		, source.replace("fetch-depth: 1", "fetch-depth: 0")
		, source.replace("persist-credentials: false", "persist-credentials: true")
		, source.replace("            tests\n", "            tests/helpers\n")
		, source.replace("            src\n", "            docs/evidence\n")
		, source.replace("            scripts\n", "")
		, source.replace("            integrations\n", "")
		, source.replace("            site-smgen\n", "")
		, source.replaceAll("            /integrations/guarantees/\n", "")
		, source.replaceAll("            /site-smgen/templates/gallery.php\n", "")
		, source.replace("sparse-checkout-cone-mode: true", "sparse-checkout-cone-mode: false")
		, source.replace("          sparse-checkout-cone-mode: false"
			, "          sparse-checkout-cone-mode: true")
		, source.replace("            /docs/evidence/*/index.json\n", "")
		, source.replace("node scripts/materialize-core-contract-evidence.mjs"
			, "node scripts/snapshot-core-contract-evidence.mjs")
		, source.replace("create-core-type-surface-evidence-receipt.mjs"
			, "snapshot-core-type-surface-evidence.mjs")
		, source.replace("--type-surface-receipt build/core-type-surface/receipt.json"
			, "--type-surface-receipt build/core-type-surface/missing.json")
		, source.replace("build/core-evidence/core-shard-${{ matrix.shard }}-evidence.json"
			, "build/core-shards/core-shard-${{ matrix.shard }}.json")
		, source.replace("node scripts/core-contract-toolchains.mjs"
			, "node scripts/snapshot-core-contract-toolchains.mjs")
		, source.replace("steps.core-toolchains.outputs.component == 'true'"
			, "matrix.shard == 10")
		, source.replace("bash scripts/bootstrap-toolchains.sh\n"
			, "true")
		, source.replace("bash scripts/build-lean-link-spike.sh", "true")
		, source.replace("            .toolchains/elan\n"
			, "            .toolchains/downloads\n            .toolchains/elan\n")
		, source.replace("          sparse-checkout: |", "          filter: tree:0\n          sparse-checkout: |")
		, source.replace("/opt/hostedtoolcache/CodeQL", "/opt/hostedtoolcache")
		, source.replace('df -h / "$GITHUB_WORKSPACE"', "true")
		, source.replace("Report disk and memory after the shard\n        if: always()"
			, "Report disk and memory after the shard\n        if: success()")
		, source.replace("needs: [static, type_surface, contract]"
			, "needs: [static, contract]")
		, source.replace("if: always()", "if: success()")
		, source.replace("merge-multiple: true", "merge-multiple: false")
		, source.replace("overwrite: true", "overwrite: false")
		, source.replace("check-core-contract-shards.mjs", "snapshot-core-contract-shards.mjs")
		, source.replace('test "$CONTRACT_RESULT" = success', "true")
		, source.replace('test "$TYPE_SURFACE_RESULT" = success', "true")
		, source.replace("        run: |\n          source scripts/env.sh\n", "        continue-on-error: true\n        run: |\n          source scripts/env.sh\n")
		, source.replace("while sleep 30; do", "while sleep 300; do")
		, source.replace("              free -m\n", "")
		, source.replace("--sort=-rss | head -n 6", "--sort=pid | head -n 6")
		, source.replace("          trap 'kill \"$memory_sampler\" 2>/dev/null || true' EXIT\n", "")
		, source.replace("2>/dev/null || true' EXIT", "2>/dev/null; exit 0' EXIT")
		, source.replace("          ) &\n", "          )\n")
	].entries()) {
		assert.notEqual(changed, source, `workflow mutation ${index}`);
		assert.throws(() => assertCoreQualityBudget(changed), undefined
			, `workflow mutation ${index}`);
	}
});

test("Core shard memory sampler stops without masking the shard status", async () => {
	const source = await readFile(".github/workflows/quality.yml", "utf8");
	const step = /- name: Run one closed contract shard\n(?: {8}.*\n)*? {8}run: \|\n((?: {10}.*\n)+)/u.exec(source);
	assert.ok(step, "The shard step must keep one literal run script");
	const script = step[1].replace(/^ {10}/gmu, "");
	const shard = /bash scripts\/run-test-profile\.sh contract \\\n.*\\\n.*\n/u;
	assert.match(script, shard);
	const directory = await mkdtemp(join(tmpdir(), "core-memory-sampler-"));
	try
	{
		for(const status of [0, 7])
		{
			// A shard that outlives several samples and then exits with its own status.
			const stub = script.replace("source scripts/env.sh\n", "")
				.replace("while sleep 30; do", "while sleep 0.2; do")
				.replace(shard, `sleep 1\n(exit ${status})\n`);
			const result = spawnSync("bash", ["-e", "-c", stub], {
				cwd: directory, encoding: "utf8", timeout: 10_000
				, env: { PATH: process.env.PATH }
			});
			assert.equal(result.error, undefined
				, "A leaked sampler keeps the step output open");
			assert.equal(result.signal, null);
			assert.equal(result.status, status);
			assert.ok(result.stdout.split("\n").filter(line =>
				line.startsWith("core-memory ")).length >= 2, result.stdout);
			assert.match(result.stdout, /^Mem:/mu);
			assert.match(result.stdout, /^\s*PID\s+RSS\s+ELAPSED\s+COMMAND$/mu);
		}
	}
	finally
	{
		await rm(directory, { recursive: true, force: true });
	}
});

test("Hosted Core bounds each closed shard without truncating the profile", async () => {
	const [source, shards] = await Promise.all([
		readFile("scripts/run-test-profile.mjs", "utf8")
		, readFile("scripts/core-contract-shards.mjs", "utf8")
	]);
	assertCoreProcessBudget(source, shards);
	for(const [index, changed] of [
		source.replace("manifest?.costs.concurrency ?? 2"
			, "manifest?.costs.concurrency ?? 3")
		, source.replace("--max-old-space-size=4096", "--max-old-space-size=8192")
		, source.replace('arguments_[2] !== "--shard-manifest"', 'arguments_[2] !== "--optional-manifest"')
		, source.replace('requested !== "contract"', 'requested !== "all"')
		, source.replace("manifest?.selection.files", "complete.slice(0, 10)")
		, source.replace("canonicalJson(manifest)", '"accepted"')
		, source.replace(" && process.env.CI === \"true\"", "")
		, source.replace("...selected", "...selected.slice(0, 10)")
		, source.replace("env: childEnvironment", "env: process.env")
		, source.replace("boundedHostedCore ? {", "!boundedHostedCore ? {")
		, source.replace("[process.env.NODE_OPTIONS, \"--max-old-space-size=4096\"]"
			, "[\"--max-old-space-size=4096\", process.env.NODE_OPTIONS]")
		, source.replace("...boundedHostedCore ? [hostedCoreConcurrency] : []", "...[]")
		, source.replace("...boundedHostedCore ? [hostedCoreConcurrency] : []"
			, "...boundedHostedCore ? [\"--test-concurrency=2\"] : []")
		, shards.replace('label === "4/12" ? 1 : 2'
			, 'label === "5/12" ? 1 : 2')
		, shards.replace('"4/12": Object.freeze([coreContractSerialPath])'
			, '"5/12": Object.freeze([coreContractSerialPath])')
	].entries()) {
		const changedRunner = index < 13 ? changed : source;
		const changedShards = index < 13 ? shards : changed;
		assert.ok(changedRunner !== source || changedShards !== shards
			, `runner mutation ${index}`);
		assert.throws(() => assertCoreProcessBudget(changedRunner, changedShards), undefined
			, `runner mutation ${index}`);
	}
});

// Force a different placement even when the current schedule already puts
// HostNull on the first shard. A heavier independent file takes that slot.
const moveHostNull = (manifest, onFirstShard) => {
	manifest.costs["tests/host-null-npm-installed.test.mjs"].minutes = 300;
	if(onFirstShard) manifest.costs["tests/nominal-primitive-subtype.test.mjs"].minutes = 301;
};

test("Core compiler prerequisites follow the selected behavior tests", async () => {
	const paths = await collectCoreContractTestPaths();
	assert.deepEqual(coreContractToolchainTests, {
		component: ["tests/host-null-npm-installed.test.mjs"]
	});
	const plans = coreContractShardLabels.map(label =>
		coreContractToolchainPlan(paths, label));
	const requiringComponent = plans.filter(plan =>
		plan.toolchains.component.required);
	assert.equal(requiringComponent.length, 1);
	assert.deepEqual(requiringComponent[0].toolchains.component.files
		, ["tests/host-null-npm-installed.test.mjs"]);
	assert.ok(requiringComponent[0].selectionSha256);
	for(const plan of plans.filter(item =>
		!item.toolchains.component.required))
		assert.deepEqual(plan.toolchains.component.files, []);

	const shifted = ["tests/000-core-shard-shift.test.mjs", ...paths].toSorted();
	assert.throws(() => coreContractToolchainPlan(shifted, "1/12")
		, /lacks 1 contract paths: tests\/000-core-shard-shift\.test\.mjs/u
		, "An uncosted file fails closed instead of shifting the partition");
	// Re-costing HostNull moves it between shards; the requirement follows it.
	const moved = structuredClone(coreContractCostManifest);
	moveHostNull(moved, plans[0].toolchains.component.required);
	const movedPlans = coreContractShardLabels.map(label =>
		coreContractToolchainPlan(paths, label, moved));
	const movedComponent = movedPlans.filter(plan =>
		plan.toolchains.component.required);
	assert.equal(movedComponent.length, 1
		, "Repartitioning preserves the file-derived component-build requirement");
	assert.notDeepEqual(movedComponent[0].shard, requiringComponent[0].shard
		, "The test-file requirement follows HostNull into its new shard");
	assert.notEqual(movedComponent[0].selectionSha256, requiringComponent[0].selectionSha256);
});

test("the authenticated cost manifest is deeply immutable", async () => {
	const paths = await collectCoreContractTestPaths();
	const path = "tests/host-null-npm-installed.test.mjs";
	const manifest = coreContractCostManifest;
	for(const value of [manifest, manifest.provenance, manifest.provenance.jobs
		, manifest.costs, manifest.costs[path]])
		assert.ok(Object.isFrozen(value));
	const before = coreContractShardPlan(paths);
	assert.throws(() => { manifest.costs[path].minutes = 300; }, TypeError);
	assert.throws(() => { manifest.costs["tests/zz-injected.test.mjs"] = {
		basis: "sampler-max-etime", measured: true, minutes: 1
	}; }, TypeError);
	assert.throws(() => { delete manifest.costs[path]; }, TypeError);
	assert.throws(() => { manifest.defaultMinutes = 0.01; }, TypeError);
	assert.deepEqual(coreContractShardPlan(paths), before);
	assert.deepEqual(coreContractShardManifest(paths, "1/12").costs.sha256
		, coreContractCostsSha256);
	// Control: the same edit on a thawed copy does move files between shards.
	const thawed = structuredClone(manifest);
	moveHostNull(thawed, before[0].files.includes(path));
	const after = coreContractShardPlan(paths, thawed);
	assert.notDeepEqual(after, before);
	assert.notEqual(after[0].files.includes(path), before[0].files.includes(path));
	assert.notEqual(coreContractShardManifest(paths, "1/12", thawed).costs.sha256
		, coreContractCostsSha256);
});

test("history inventory checks reuse the authenticated type-surface pass", async () => {
	const paths = [
		"tests/native-edge-array-harness-history.test.mjs"
		, "tests/perl-relocated-promotion.test.mjs"
		, "tests/reviewed-fin-refusal-history.test.mjs"
		, "tests/wasm-ci-array-history.test.mjs"
		, "tests/wasm-entry-archive-history.test.mjs"
		, "tests/wasm-entry-controls-history.test.mjs"
		, "tests/wasm-entry-harness-history.test.mjs"
		, "tests/helpers/cpp-fin-dispatch-integration-tests.mjs"
		, "tests/helpers/fin-container-evidence-ci-tests.mjs"
		, "tests/helpers/fin-entry-integration-tests.mjs"
		, "tests/helpers/perl-closure-native-budget-tests.mjs"
		, "tests/helpers/reviewed-fin-refusal-ci-tests.mjs"
	];
	for(const path of paths)
	{
		const source = await readFile(path, "utf8");
		assert.match(source, /await readTypeSurface\(\)/u, path);
		assert.doesNotMatch(source
			, /sha256\(await readFile\(file[.]path\)\), file[.]sha256/u
			, `${path}: do not rehash the complete live corpus`);
	}

	const producerPath = "tests/hosted-container-inventory.test.mjs";
	const producerSource = await readFile(producerPath, "utf8");
	assert.match(producerSource
		, /import \{ typeSurfaceContractsAtProducer \} from "[.]\/helpers\/producer-source[.]mjs";/u
		, `${producerPath}: reuse the shared authenticated producer reader`);
	assert.match(producerSource
		, /typeSurfaceContractsAtProducer\(\s*hostedContainerInventoryPredecessor\s*\)/u
		, `${producerPath}: historical classification uses producer contracts`);
	assert.doesNotMatch(producerSource, /await readTypeSurface\(\)/u
		, `${producerPath}: historical classification must not use live contracts`);
	assert.doesNotMatch(producerSource
		, /git", \["show", `\$\{revision\}:/u
		, `${producerPath}: do not duplicate the producer reader`);
	assert.doesNotMatch(producerSource
		, /sha256\(await readFile\(file[.]path\)\), file[.]sha256/u
		, `${producerPath}: do not rehash the complete live corpus`);
});

test("inherited-record history reads its immutable record endpoint", async () => {
	const source = await readFile(
		"tests/helpers/inherited-checked-record-promotion-source-history-tests.mjs"
		, "utf8"
	);
	assert.match(source
		, /import \{ sourceAtFinHistoryRecordSource \} from "[.]\/source-at-fin-history-milestone[.]mjs";/u);
	assert.equal([...source.matchAll(/sourceAtFinHistoryRecordSource\(/gu)].length, 2
		, "Both updated and added sources must use the immutable record endpoint");
	assert.doesNotMatch(source, /sourceAtFinHistoryMilestone/u
		, "The inherited-record replay must not reconstruct the complete Fin history hub");
});

test("owned callback negatives reuse only an authenticated source identity", async () => {
	const source = await readFile(
		"tests/helpers/owned-callback-result-evidence.mjs", "utf8");
	const producer = await readFile(
		"tests/helpers/owned-callback-result-producer.mjs", "utf8");
	const start = source.indexOf("const assertOwnedCallbackResultSources");
	const end = source.indexOf("\n};", start) + 3;
	assert.ok(start >= 0 && end > start);
	const helper = source.slice(start, end);
	assert.match(source, /let authenticatedSourceIdentity;/u);
	assert.match(helper, /const identity = hash\(sources\);/u
		, "Cache selection must include every supplied source digest");
	assert.match(helper
		, /if\(authenticatedSourceIdentity === identity\) return;/u);
	assert.match(helper
		, /for\(const \[path, value\] of Object\.entries\(sources\)\)[\s\S]*bytesAtProducer\([\s\S]*ownedCallbackResultProducer, path, value/u
		, "A new identity must authenticate every source at the immutable producer");
	assert.ok(helper.indexOf("authenticatedSourceIdentity = identity;")
		> helper.indexOf("for(const [path, value] of Object.entries(sources))")
		, "The cache must publish only after complete byte authentication");
	assert.equal([...source.matchAll(
		/await assertOwnedCallbackResultSources\(record\.sources\);/gu
	)].length, 1);
	assert.match(producer
		, /readBytes: async \(path, expected = sources\[path\]\) => \{[\s\S]*bytesAtProducer\(ownedCallbackResultProducer, path, expected\)/u);
	assert.equal([...source.matchAll(/replay\.readBytes, sources/gu)].length, 3
		, "Every retained CLI inventory must read exact producer bytes");
	assert.match(source
		, /if\(sha256\(text\) !== sources\[path\]\)\n\t+text = beforeCallbackInventoryRepair/u
		, "Exact producer runtime sources must stop before the history hub");
});

test("legacy owned projections authenticate immutable producer trees", async () => {
	const milestones = [
		["tests/helpers/owned-host-evidence.mjs"
			, "650641c1274543a334aa7d50c43c70de945984a0"]
		, ["tests/helpers/owned-cpp-evidence.mjs"
			, "511f43f1b02a6bddb5517f47a497e8eda766a065"]
		, ["tests/helpers/owned-rust-evidence.mjs"
			, "78d2e09252d81f0b123d6175bb6ea454c9205577"]
		, ["tests/helpers/owned-python-evidence.mjs"
			, "ef9bd830d49a932a13bbc0d683a7a14cd7139b62"]
	];
	for(const [path, producer] of milestones)
	{
		const source = await readFile(path, "utf8");
		assert.ok(source.includes(`Producer = "${producer}"`), path);
		assert.match(source, /bytesAtProducer\(/u, path);
		assert.match(source, /typeSurfaceContractsAtProducer\(/u, path);
		assert.match(source
			, /moduleAtProducer\([\s\S]*"src\/adoption\/type-surface[.]mjs"/u
			, path);
		assert.doesNotMatch(source
			, /const current = [^;]*await readFile\(path\)/u, path);
	}
});

test("recursive callable history authenticates its immutable producer chain", async () => {
	const recursiveMilestones = [
		["dotnet", "e3ebe7870a10e98d0215b3b09fc3910d719ddc0b"]
		, ["perl", "a8a255329c102155add79169d71a05246190b8fd"]
		, ["ruby", "7cf6ee0bf049502eb9b581c8cc6efb88dc9aeddc"]
		, ["rust", "8dcaf9b69beb73b756743e36c075f58c2bc82f86"]
		, ["python", "172baa67067a549454fb79449d205f939474e58b"]
	];
	for(const [name, producer] of recursiveMilestones)
	{
		const helper = await readFile(
			`tests/helpers/${name}-recursive-callable-evidence.mjs`, "utf8");
		const testSource = await readFile(
			`tests/${name}-recursive-callable-evidence.test.mjs`, "utf8");
		assert.ok(helper.includes(`Producer\n\t= "${producer}"`), name);
		assert.match(helper, /sourceAtProducer\(/u, name);
		assert.match(helper, /typeSurfaceContractsAtProducer\(/u, name);
		assert.match(helper
			, /moduleAtProducer\([\s\S]*"src\/adoption\/type-surface[.]mjs"/u
			, name);
		assert.doesNotMatch(helper
			, /const priorSource = async[^;]*await readFile\(path/u, name);
		assert.match(testSource, /bytesAtProducer\(/u, name);
	}
	const structuredMilestones = [
		["native-recursive-callable-evidence.mjs"
			, "2273d357fc959cf88bf7b0e1aea70e908ba1ba4d"]
		, ["wit-structured-callable-evidence.mjs"
			, "136e4942ed32bd923cb721eb80aa038cfaa07f74"]
		, ["php-wasm-structured-callable-evidence.mjs"
			, "7294b0cc57153e53e118789ed83a300d43236f18"]
		, ["php-structured-callable-evidence.mjs"
			, "89c43a33eb639bc8a2ca19df697ba56e9cfacae9"]
		, ["npm-structured-callable-evidence.mjs"
			, "073ccdf8eb399e419bdafd233f40d9c55273ebb0"]
		, ["perl-structured-callable-evidence.mjs"
			, "8538d3f67b0cdfffabf35b95153a15ecd56d84f5"]
	];
	for(const [name, producer] of structuredMilestones)
	{
		const helper = await readFile(`tests/helpers/${name}`, "utf8");
		assert.ok(helper.includes(`Producer\n\t= "${producer}"`), name);
		assert.match(helper, /sourceAtProducer\(/u, name);
		assert.match(helper, /typeSurfaceContractsAtProducer\(/u, name);
		assert.match(helper
			, /moduleAtProducer\([\s\S]*"src\/adoption\/type-surface[.]mjs"/u
			, name);
		assert.doesNotMatch(helper
			, /const priorSource = async[^;]*await readFile\(path/u, name);
	}
	for(const [name, producer] of [
		["c-structured-callable-evidence.mjs"
			, "9e6eb510535a6907c37d63f89ecbe0ac66927c32"]
		, ["wit-recursive-acceptance.mjs"
			, "ef6ff9ff0e03a659ffe1e9d12b821453399bff9d"]
		, ["wit-composition-evidence.mjs"
			, "60c4262eacacc6b668f16a6778b535a3f2d68a54"]
	]) {
		const helper = await readFile(`tests/helpers/${name}`, "utf8");
		assert.ok(helper.includes(`Producer\n\t= "${producer}"`), name);
		assert.match(helper, /sourceAtProducer\(/u, name);
		assert.doesNotMatch(helper
			, /beforeWitAcceptance\([^;]*await readFile/u, name);
	}
	const historical = await readFile(
		"tests/helpers/historical-type-surface-cells.mjs", "utf8");
	assert.match(historical
		, /const checkedRecordShape = Object[.]freeze\(/u);
	assert.doesNotMatch(historical, /readFile/u
		, "Historical classification must not parse the live 98 MiB inventory");
});

test("Core shard enumeration has one repository-wide code-unit order", async t => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-core-shards-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, "tests", "internal"), { recursive: true });
	for(const path of [
		"tests/a_b.test.mjs", "tests/a-b.test.mjs"
		, "tests/internal/z.test.mjs", "tests/internal-x.test.mjs"
	]) {
		await writeFile(join(root, path), "");
	}
	assert.deepEqual(await collectRepositoryTestPaths(root), [
		"tests/a-b.test.mjs", "tests/a_b.test.mjs"
		, "tests/internal-x.test.mjs", "tests/internal/z.test.mjs"
	]);
});

test("Core shard manifests cover every contract file exactly once", async () => {
	const paths = await collectCoreContractTestPaths();
	assert.ok(paths.length > 800);
	const manifests = coreContractShardLabels.map(label =>
		coreContractShardManifest(paths, label));
	const accepted = verifyCoreContractShardManifests(paths, manifests);
	assert.deepEqual(accepted, {
		schemaVersion: 1, partition: "capacity-balanced-lpt-v2", shards: 12
		, contractFiles: paths.length, contractSha256: manifests[0].contract.sha256
		, costsSha256: coreContractCostsSha256
	});
	assert.equal(coreContractPartition, "capacity-balanced-lpt-v2");
	assert.deepEqual(coreContractShardConcurrency, Object.fromEntries(
		coreContractShardLabels.map(label => [label, label === "4/12" ? 1 : 2])));
	assert.deepEqual(coreContractPinnedFiles, {
		"4/12": [coreContractSerialPath]
	});
	const costs = coreContractCosts(paths);
	const normalizedLoads = manifests.map(item =>
		item.costs.minutes / item.costs.concurrency);
	for(const manifest of manifests)
	{
		const label = `${manifest.shard.index}/${manifest.shard.total}`;
		assert.equal(manifest.costs.sha256, coreContractCostsSha256);
		assert.equal(manifest.costs.minutes, manifest.selection.files
			.reduce((sum, path) => sum + costs.get(path), 0) / 100);
		assert.equal(manifest.costs.concurrency, coreContractShardConcurrency[label]);
		const ordered = manifest.selection.files.slice(label === "4/12" ? 1 : 0);
		assert.deepEqual(ordered, ordered.toSorted((left, right) =>
			costs.get(right) - costs.get(left)
				|| (left < right ? -1 : left > right ? 1 : 0)));
	}
	assert.equal(manifests[3].selection.files[0], coreContractSerialPath);
	assert.ok(manifests.every((manifest, index) => index === 3
		|| !manifest.selection.files.includes(coreContractSerialPath)));
	// Capacity-aware greedy placement keeps modeled wall times within one item.
	const heaviestNormalized = Math.max(...[...costs.values()].map(cost => cost / 100));
	assert.ok(Math.max(...normalizedLoads) - Math.min(...normalizedLoads)
		<= heaviestNormalized
		, `normalized shard loads ${normalizedLoads.join(", ")} differ by more than the heaviest file ${heaviestNormalized}`);
	for(const mutate of [
		values => values.pop()
		, values => { values[11] = structuredClone(values[10]); }
		, values => { values[0].selection.files[0] = values[1].selection.files[0]; }
		, values => { values[0].contract.sha256 = "0".repeat(64); }
		, values => { values[0].costs.sha256 = "0".repeat(64); }
		, values => { values[0].costs.minutes += 0.01; }
		, values => { values[0].costs.concurrency = 1; }
		, values => { values[0].unexpected = true; }
	]) {
		const changed = structuredClone(manifests); mutate(changed);
		assert.throws(() => verifyCoreContractShardManifests(paths, changed));
	}
});

test("Core cost manifest is canonical, provenance-bearing and closed over the contract profile", async () => {
	const paths = await collectCoreContractTestPaths();
	const source = await readFile(coreContractCostsPath, "utf8");
	assert.equal(source, canonicalJson(coreContractCostManifest));
	assert.equal(coreContractCostManifest.partition, coreContractPartition);
	assert.deepEqual(Object.keys(coreContractCostManifest.costs).toSorted(), paths);
	const { provenance } = coreContractCostManifest;
	assert.match(provenance.headSha, /^[a-f0-9]{40}$/u);
	assert.ok(provenance.run > 0 && provenance.attempt > 0);
	assert.ok(provenance.method.includes("core-memory sampler"));
	assert.ok(provenance.method.includes("conservative high-water"));
	const bases = new Map();
	for(const entry of Object.values(coreContractCostManifest.costs))
		bases.set(entry.basis, (bases.get(entry.basis) ?? 0) + 1);
	assert.ok(bases.get("sampler-max-etime") > 0, "at least one measured file");
	assert.equal(provenance.measuredRows, Object.values(coreContractCostManifest.costs)
		.filter(entry => entry.measured).length);
	assert.equal(provenance.floorRows, Object.values(coreContractCostManifest.costs)
		.filter(entry => !entry.measured).length);
	assert.deepEqual(Object.keys(provenance.jobs).map(Number).toSorted((a, b) => a - b)
		, Array.from({ length: 12 }, (_, index) => index + 1));
	assert.match(provenance.previousCostManifest.sha256, /^[a-f0-9]{64}$/u);
	// Unknown and stale paths fail closed rather than planning with a default.
	assert.throws(() => coreContractCosts([...paths, "tests/zz-unrecorded.test.mjs"].toSorted())
		, /lacks 1 contract paths: tests\/zz-unrecorded\.test\.mjs/u);
	assert.throws(() => coreContractCosts(paths.slice(0, -1))
		, /cites 1 paths outside the contract profile/u);
	const broken = structuredClone(coreContractCostManifest);
	broken.costs[paths[0]].minutes = 0;
	assert.throws(() => coreContractCosts(paths, broken), /must be positive/u);
});

test("cost-balanced planning is deterministic with explicit tie-breaking", () => {
	const costs = new Map([
		["tests/d.test.mjs", 500]
		, ["tests/a.test.mjs", 500]
		, ["tests/c.test.mjs", 300]
		, ["tests/b.test.mjs", 300]
		, ["tests/e.test.mjs", 100]
		, ["tests/f.test.mjs", 100]
	]);
	const plan = planCostBalancedShards(costs, 3);
	// Heaviest first, equal costs by path; least-loaded shard, equal loads by index.
	assert.deepEqual(plan.map(shard => shard.index), [1, 2, 3]);
	assert.deepEqual(plan.map(shard => shard.centiminutes), [600, 600, 600]);
	// a→1, d→2, b→3, c→3 (least loaded), then e→1 and f→2 by lowest index.
	assert.deepEqual(plan.map(shard => [...shard.files]), [
		["tests/a.test.mjs", "tests/e.test.mjs"]
		, ["tests/d.test.mjs", "tests/f.test.mjs"]
		, ["tests/b.test.mjs", "tests/c.test.mjs"]
	]);
	assert.deepEqual(planCostBalancedShards(costs, 3), plan);
	assert.deepEqual(planCostBalancedShards(new Map([...costs].reverse()), 3), plan);
	const capacityPlan = planCostBalancedShards(costs, 3, {
		capacities: [2, 1, 2], pinned: { 1: ["tests/a.test.mjs"] }
	});
	assert.deepEqual(capacityPlan.map(shard => ({
		centiminutes: shard.centiminutes, concurrency: shard.concurrency
		, files: [...shard.files]
	})), [
		{ centiminutes: 700, concurrency: 2
			, files: ["tests/d.test.mjs", "tests/e.test.mjs", "tests/f.test.mjs"] }
		, { centiminutes: 500, concurrency: 1, files: ["tests/a.test.mjs"] }
		, { centiminutes: 600, concurrency: 2
			, files: ["tests/b.test.mjs", "tests/c.test.mjs"] }
	]);
	const everyFile = plan.flatMap(shard => shard.files).toSorted();
	assert.deepEqual(everyFile, [...costs.keys()].toSorted());
	assert.throws(() => planCostBalancedShards(new Map(), 3));
	assert.throws(() => planCostBalancedShards(costs, 3
		, { capacities: [2, 1] }));
	assert.throws(() => planCostBalancedShards(costs, 3
		, { capacities: [2, 0, 2] }));
	assert.throws(() => planCostBalancedShards(costs, 3
		, { pinned: { 3: ["tests/a.test.mjs"] } }));
	assert.throws(() => planCostBalancedShards(costs, 3
		, { pinned: { 1: ["tests/missing.test.mjs"] } }));
	assert.throws(() => planCostBalancedShards(costs, 3
		, { pinned: { 0: ["tests/a.test.mjs"], 1: ["tests/a.test.mjs"] } }));
});

test("Core aggregate authenticates every manifest from an evidence-free sparse checkout", async t => {
	const root = resolve(".");
	const directory = await mkdtemp(join(tmpdir(), "lean-core-aggregate-sparse-"));
	t.after(() => rm(directory, { recursive: true, force: true }));
	const checkout = join(directory, "repository");
	const git = (arguments_, cwd = root) => execFileSync("git", arguments_
		, { cwd, encoding: "utf8", maxBuffer: 1024 * 1024, timeout: 30000 });
	const revision = git(["rev-parse", "HEAD"]).trim();
	git(["clone", "--quiet", "--shared", "--no-checkout", root, checkout]);
	git(["sparse-checkout", "set", "--cone", "scripts", "src", "tests"], checkout);
	git(["checkout", "--quiet", "--detach", revision], checkout);
	assert.equal(git(["rev-parse", "HEAD"], checkout).trim(), revision);
	await assert.rejects(access(join(checkout, "docs")), { code: "ENOENT" });
	assert.deepEqual(await collectRepositoryTestPaths(checkout)
		, await collectRepositoryTestPaths(root));
	const paths = await collectCoreContractTestPaths(root);
	assert.deepEqual(await collectCoreContractTestPaths(checkout), paths);
	const manifests = coreContractShardLabels.map(label =>
		coreContractShardManifest(paths, label));
	const manifestDirectory = join(directory, "manifests");
	await mkdir(manifestDirectory);
	for(const manifest of manifests)
		await writeFile(join(manifestDirectory
			, `core-shard-${manifest.shard.index}.json`), canonicalJson(manifest));
	const verify = () => execFileSync(process.execPath
		, ["scripts/check-core-contract-shards.mjs", manifestDirectory]
		, { cwd: checkout, encoding: "utf8", stdio: "pipe", maxBuffer: 1024 * 1024, timeout: 30000 });
	assert.deepEqual(JSON.parse(verify())
		, verifyCoreContractShardManifests(paths, manifests));
	t.diagnostic(`Complete sparse aggregate: ${paths.length} contract files across twelve shards at ${revision}`);
	const changed = structuredClone(manifests[0]);
	changed.selection.files.pop();
	await writeFile(join(manifestDirectory, "core-shard-1.json"), canonicalJson(changed));
	assert.throws(verify, /Core shard 1\/12/u);
});

test("checked-record evidence runs in bounded process-isolated partitions", async () => {
	const aggregate = await readFile("tests/checked-records.test.mjs", "utf8");
	assert.doesNotMatch(aggregate, /import "\.\/helpers\/checked-record-/u);
	const observed = [];
	for(const [path, expected] of Object.entries(
		checkedRecordEvidencePartitions
	)) {
		const source = await readFile(path, "utf8");
		const imports = [...source.matchAll(
				/^import "\.\/helpers\/((?:dependent-)?checked-record-[^"]+-tests\.mjs)";$/gmu
		)].map(match => match[1]);
		assert.deepEqual(imports, expected, path);
		assert.ok(imports.length > 0 && imports.length <= 6, path);
		observed.push(...imports);
	}
	assert.equal(new Set(observed).size, observed.length);
	assert.equal(observed.length, 59);
});

test("recursive checked-record whitespace rules stay inside each archive", async () => {
	const root = await readFile(".gitattributes", "utf8");
	assert.doesNotMatch(root, /recursive-checked-record-(?:wit|rust|php)-20261017/u);
	const attributes = {
		"docs/evidence/recursive-checked-record-wit-20261017/.gitattributes": "# Preserve byte-authenticated package outputs without normalizing producer whitespace.\n*-mutual/records/package/share/lean-bridge/component/generated.lean whitespace=-blank-at-eol\n*/records/package/share/lean-bridge/licenses/Lean-LICENSE whitespace=-blank-at-eof\n*/records/package/share/lean-bridge/licenses/Wasmtime-LICENSE whitespace=-blank-at-eof\n*/records/package/src/*_wasmtime.c whitespace=-blank-at-eof\n"
		, "docs/evidence/recursive-checked-record-rust-20261017/.gitattributes": "# Preserve byte-authenticated package outputs without normalizing producer whitespace.\n*-mutual/records/package/lean-bridge/component/generated.lean whitespace=-blank-at-eol\n*/records/package/lean-bridge/licenses/Lean-LICENSE whitespace=-blank-at-eof\n"
		, "docs/evidence/recursive-checked-record-php-20261017/.gitattributes": "# Preserve byte-authenticated package and installation outputs.\n*/records/installation/vendor/composer/autoload_static.php whitespace=-blank-at-eol\n*-mutual/records/package/lean-bridge/component/generated.lean whitespace=-blank-at-eol\n*/records/package/licenses/Lean-LICENSE whitespace=-blank-at-eof\n*/records/package/src/Internal/GraphNative.php whitespace=-blank-at-eof\n"
	};
	for(const [path, expected] of Object.entries(attributes))
		assert.equal(await readFile(path, "utf8"), expected, path);
	const paths = [
		"docs/evidence/recursive-checked-record-wit-20261017/ordinary-mutual/records/package/share/lean-bridge/component/generated.lean"
		, "docs/evidence/recursive-checked-record-wit-20261017/ordinary-mutual/records/package/share/lean-bridge/licenses/Lean-LICENSE"
		, "docs/evidence/recursive-checked-record-wit-20261017/ordinary-mutual/records/package/src/mutualcheckedrecords_wasmtime.c"
		, "docs/evidence/recursive-checked-record-rust-20261017/ordinary-mutual/records/package/lean-bridge/component/generated.lean"
		, "docs/evidence/recursive-checked-record-php-20261017/ordinary-mutual/records/installation/vendor/composer/autoload_static.php"
		, "docs/evidence/recursive-checked-record-php-20261017/ordinary-mutual/records/package/src/Internal/GraphNative.php"
		, "docs/evidence/recursive-checked-record-php-20261017/index.json"
	];
	const values = ["-blank-at-eol", "-blank-at-eof", "-blank-at-eof"
		, "-blank-at-eol", "-blank-at-eol", "-blank-at-eof", "unspecified"];
	const output = execFileSync("git", ["check-attr", "whitespace", "--", ...paths]
		, { encoding: "utf8" }).trim().split("\n");
	assert.deepEqual(output, paths.map((path, index) =>
		`${path}: whitespace: ${values[index]}`));
});

/** The four Core roots that replaced one umbrella, each owning one former entrypoint. */
const componentMirrorRoots = Object.freeze({
	"tests/component-refinement-mirrors.test.mjs": "./helpers/component-refinement-mirrors-source-tests.mjs"
	, "tests/component-nominal-subtype.test.mjs": "./helpers/component-nominal-subtype-tests.mjs"
	, "tests/component-nominal-subtype-history.test.mjs": "./helpers/component-nominal-subtype-history-tests.mjs"
	, "tests/nominal-primitive-subtype.test.mjs": "./helpers/nominal-primitive-subtype-tests.mjs"
});

const sideEffectImports = source =>
	[...source.matchAll(/^import "([^"]+)";$/gmu)].map(match => match[1]);

/**
 * Walk every static relative import below a root, recording which modules
 * register tests at import.
 *
 * @param root - Repository-relative test root.
 */
const staticImportClosure = async root => {
	const modules = new Map([[root, false]]);
	const pending = [root];
	while(pending.length > 0)
	{
		const path = pending.pop();
		let source;
		try
		{
			source = await readFile(path, "utf8");
		}
		catch(error)
		{
			// Generated-source templates quote imports of files that never exist here.
			if(error.code !== "ENOENT") throw error;
			modules.delete(path); continue;
		}
		modules.set(path, /^test\(/mu.test(source));
		for(const match of source.matchAll(
			/^(?:import|export)[^;]*?from\s+"(\.{1,2}\/[^"]+\.mjs)";|^import\s+"(\.{1,2}\/[^"]+\.mjs)";/gmu
		)) {
			const target = join(dirname(path), match[1] ?? match[2]);
			// Only repository tests register node:test cases.
			if(!target.startsWith("tests/") || modules.has(target)) continue;
			modules.set(target, false); pending.push(target);
		}
	}
	return modules;
};

test("four Core roots execute the former umbrella's entrypoints exactly once", async () => {
	const former = [
		"./helpers/component-refinement-mirrors-source-tests.mjs"
		, "./helpers/component-nominal-subtype-tests.mjs"
		, "./helpers/component-nominal-subtype-history-tests.mjs"
		, "./helpers/nominal-primitive-subtype-tests.mjs"
	];
	const umbrella = "tests/component-refinement-mirrors.test.mjs";
	const owners = new Map(), entrypoints = [];
	for(const [root, entrypoint] of Object.entries(componentMirrorRoots))
	{
		const source = await readFile(root, "utf8");
		assert.equal(classifyRepositoryTest(root), "contract", root);
		assert.deepEqual(sideEffectImports(source), [entrypoint], root);
		assert.doesNotMatch(source, /\.test\.mjs"/u, `${root} must not import another root`);
		assert.equal([...source.matchAll(/^test\(/gmu)].length, root === umbrella ? 16 : 0
			, `${root} direct tests`);
		entrypoints.push(entrypoint);
		for(const [module, registers] of await staticImportClosure(root))
		{
			if(!registers || module === root) continue;
			assert.ok(!owners.has(module), `${module} runs from ${owners.get(module)} and ${root}`);
			owners.set(module, root);
		}
	}
	assert.deepEqual(entrypoints.toSorted(), former.toSorted());
	assert.equal(new Set(entrypoints).size, former.length);
	const reached = root => [...owners].filter(([, owner]) => owner === root).length;
	assert.ok(reached("tests/component-nominal-subtype.test.mjs") > 100);
	assert.ok(reached("tests/nominal-primitive-subtype.test.mjs") > 100);
	// The registration contract follows the primitive entrypoint to its root.
	const registration = await readFile("tests/helpers/nominal-primitive-subtype-npm-tests.mjs", "utf8");
	assert.ok(registration.includes('readFile("tests/nominal-primitive-subtype.test.mjs", "utf8")'));
	assert.ok(!registration.includes('readFile("tests/component-refinement-mirrors.test.mjs"'));
});

const beforeBrowserSplit = () => {
	const { revision, sha256: digest } = coreContractCostManifest.provenance.previousCostManifest;
	assert.equal(digest, "a333fce37e1445b8a51ab7431a6a718304e7e0f2a0c6fc33c4ebc6fa4303b548");
	const source = execFileSync("git", ["show", revision + ":" + coreContractCostsPath]);
	assert.equal(sha256(source), digest);
	return JSON.parse(source);
};

test("Core schedules every browser mutation once and accounts for both green timing runs", async () => {
	const paths = await collectCoreContractTestPaths();
	const { costs, provenance } = coreContractCostManifest;
	const { previousContract: previous, comparison } = provenance;
	const browser = "tests/nominal-primitive-subtype-browser-controls.test.mjs";
	const former = "tests/nominal-primitive-subtype.test.mjs";
	const prior = beforeBrowserSplit();
	const oldPaths = Object.keys(prior.costs).toSorted();
	assert.deepEqual(previous, {
		count: oldPaths.length
		, sha256: sha256(canonicalJson(oldPaths))
		, added: [browser]
		, removed: []
	});
	assert.deepEqual(paths, [...oldPaths, browser].toSorted());
	const oldShards = coreContractShardPlan(oldPaths, prior);
	for(const { files, index } of oldShards)
		for(const path of files)
		{
			const row = costs[path];
			assert.equal(row.sampledInShard, index, path);
			assert.ok([comparison, provenance].some(run => run.jobs[index] === row.job), path);
		}
	const suite = "tests/helpers/nominal-primitive-subtype-browser-archive-tests.mjs";
	const call = "await checkNominalPrimitiveSubtypeBrowserControls(";
	assert.ok(!(await readFile(suite, "utf8")).includes(call));
	assert.equal((await readFile(browser, "utf8")).split(call).length, 2);
	const plan = coreContractShardPlan(paths);
	assert.notEqual(plan.find(row => row.files.includes(browser)), plan.find(row => row.files.includes(former)));
	const minutes = seconds => Math.ceil(seconds * 100 / 60) / 100;
	assert.equal(costs[browser].minutes, minutes(Math.max(provenance.browserTapMs, comparison.browserTapMs) / 1000));
	assert.equal(costs[browser].attributedFrom, former);
	assert.deepEqual(costs[former].attributedAway, [browser]);
	const selected = costs[former].job === provenance.jobs[2] ? provenance : comparison;
	assert.equal(costs[former].minutes, minutes(costs[former].etimeSeconds - selected.browserTapMs / 1000));
	const perl = costs["tests/owned-perl-xs.test.mjs"];
	assert.equal(perl.formerControlSeconds, provenance.perlTapSeconds);
	assert.equal(perl.projectedControlSeconds, perl.formerControlSeconds / 10);
	assert.equal(perl.minutes, minutes(perl.etimeSeconds - perl.formerControlSeconds + perl.projectedControlSeconds));
});

test("the previous Core schedule accounted for all registered tests and attributed minutes", () => {
	const prior = beforeBrowserSplit();
	const paths = Object.keys(prior.costs).toSorted();
	const previous = prior.provenance.previousContract;
	assert.equal(previous.count, 1120);
	assert.equal(previous.sha256, "a1da1f6b28803108861cffeff14eab88a0c8008a17e69386b6510eaa5ddc9c04");
	assert.deepEqual(previous.removed, []);
	const priorRoots = [
		"tests/component-nominal-subtype-history.test.mjs"
		, "tests/component-nominal-subtype.test.mjs"
		, "tests/nominal-primitive-subtype.test.mjs"
	];
	assert.ok(priorRoots.every(path => previous.added.includes(path)));
	assert.equal(paths.length, previous.count + previous.added.length - previous.removed.length);
	assert.ok(previous.added.every(path => paths.includes(path)));
	assert.deepEqual(priorRoots, Object.keys(componentMirrorRoots)
		.filter(root => root !== "tests/component-refinement-mirrors.test.mjs").toSorted());
	const newlyRegistered = previous.added.filter(path => !priorRoots.includes(path));
	assert.deepEqual(newlyRegistered, paths.filter(path =>
		!priorRoots.includes(path) && !prior.costs[path].job
		&& !prior.costs[path].sampledInShard));
	assert.ok(newlyRegistered.every(path => prior.costs[path]?.basis
		=== "unobserved-under-sampling-interval"));
	const restored = [...paths.filter(path => !previous.added.includes(path)), ...previous.removed].toSorted();
	assert.equal(sha256(canonicalJson(restored)), previous.sha256);
	assert.equal(coreContractShardManifest(paths, "1/12", prior).contract.count, paths.length);
	// The umbrella's measured minutes were redistributed, not invented.
	const { costs } = prior;
	const umbrella = costs["tests/component-refinement-mirrors.test.mjs"];
	assert.equal(umbrella.basis, "sampler-max-etime-less-attributed");
	assert.deepEqual(umbrella.attributedAway, priorRoots);
	const redistributed = priorRoots.reduce((total, path) => {
		assert.equal(costs[path].basis, "tap-duration-attributed");
		assert.equal(costs[path].attributedFrom, "tests/component-refinement-mirrors.test.mjs");
		assert.ok(costs[path].measured && costs[path].tapTests > 0);
		return total + Math.round(costs[path].minutes * 100);
	}, 0);
	assert.equal(redistributed, Math.round(umbrella.attributedMinutes * 100));
	assert.equal(Math.round(umbrella.minutes * 100) + redistributed, 26747);
});
