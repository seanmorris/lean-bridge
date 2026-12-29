/**
 * Keep the entire admitted PHP-Wasm refinement CI surface closed and fatal.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import {
	assertPhpWasmCandidateReplay
	, assertPhpWasmRefinementCiWorkflow
	, phpWasmCandidateReplays
	, phpWasmRefinementCiBudget
	, phpWasmRefinementCiMatrix
} from "./php-wasm-refinement-ci-matrix.mjs";

const replaceLast = (source, expression, replacement) => {
	const match = [...source.matchAll(expression)].at(-1);
	assert.ok(match);
	return source.slice(0, match.index) + replacement
		+ source.slice(match.index + match[0].length);
};

test("the PHP-Wasm refinement CI matrix names every dedicated admitted lane", async () => {
	const expected = phpWasmRefinementCiMatrix.map(lane => lane.path).toSorted();
	const discovered = (await readdir(".github/workflows"))
		.filter(path => path.includes("php-wasm") && path.endsWith(".yml"))
		.filter(path => path !== "php-wasm-refinement-entry-promotion.yml")
		.map(path => `.github/workflows/${path}`);
	// Candidate replays are closed too, and each runs only for its exact tags.
	const replays = discovered
		.filter(path => path.startsWith(".github/workflows/candidate-"));
	assert.deepEqual(replays.toSorted(), [...phpWasmCandidateReplays].toSorted());
	for(const path of replays)
		assertPhpWasmCandidateReplay(await readFile(path, "utf8"));
	const actual = discovered.filter(path => !replays.includes(path)).toSorted();
	assert.deepEqual(actual, expected);
	assert.equal(new Set(phpWasmRefinementCiMatrix.map(lane => lane.id)).size
		, phpWasmRefinementCiMatrix.length);
	assert.deepEqual(phpWasmRefinementCiBudget(), {
		workflows: 18, acceptanceWorkflows: 14, measurementWorkflows: 4
		, measurementCells: 27, maximumConcurrentJobs: 41
	});
	const owners = [...new Set(phpWasmRefinementCiMatrix
		.flatMap(lane => lane.ownerNodes))].toSorted((left, right) => left - right);
	assert.deepEqual(owners, [
		1457, 1458, 1459, 1460, 1461, 1471, 1472, 1473, 1476, 1477
		, 1478, 1479, 1480, 1481, 1482, 1483, 1484
		, 1824, 1825, 1826, 1827
	]);
});

test("every PHP-Wasm refinement workflow retains its bounded fatal policy", async () => {
	for(const lane of phpWasmRefinementCiMatrix)
	{
		const source = await readFile(lane.path, "utf8");
		assert.deepEqual(assertPhpWasmRefinementCiWorkflow(lane, source), {
			id: lane.id, kind: lane.kind, cells: lane.cells
			, maxParallel: lane.maxParallel
			, timeoutMinutes: lane.timeoutMinutes
		});
	}
});

test("the PHP-Wasm refinement CI audit rejects policy suppression", async t => {
	let controls = 0;
	for(const lane of phpWasmRefinementCiMatrix)
	{
		const source = await readFile(lane.path, "utf8");
		const mutations = [
			source.replace("  schedule:\n", "")
			, source.replace("  workflow_dispatch:\n", "")
			, source.replace("  workflow_dispatch:\n"
				, "  workflow_dispatch:\n  merge_group:\n")
			, source.replace("  contents: read\n", "  contents: write\n")
			, source.replace("  cancel-in-progress: true\n"
				, "  cancel-in-progress: false\n")
			, source.replace("    runs-on: ubuntu-24.04\n"
				, "    runs-on: ubuntu-latest\n")
			, source.replace(`    timeout-minutes: ${lane.timeoutMinutes}\n`
				, `    timeout-minutes: ${lane.timeoutMinutes + 1}\n`)
			, source.replace("      EMCC_CORES: \"2\"\n", "      EMCC_CORES: \"4\"\n")
			, replaceLast(source, /^ {10}fetch-depth: .*$/gmu, "          fetch-depth: 1")
			, source.replace("          persist-credentials: false\n"
				, "          persist-credentials: true\n")
			, source.replace("        uses: actions/setup-node@v6\n"
				, "        uses: actions/setup-node@v5\n")
			, source.replace("          node-version: \"22.23.5\"\n"
				, "          node-version: \"20\"\n")
			, source.replace("        id: acceptance\n", "        id: optional\n")
			, source.replace("        uses: actions/upload-artifact@v7\n"
				, "        uses: actions/upload-artifact@v6\n")
			, source.replace("          if-no-files-found: error\n"
				, "          if-no-files-found: ignore\n")
			, source.replace("          retention-days: 30\n"
				, "          retention-days: 1\n")
			, source.replace(/^( {8}if: (?:\$\{\{ )?)always\(\)/mu, "$1success()")
			, source.replace("steps.acceptance.outcome != 'success'"
				, "steps.acceptance.outcome == 'failure'")
			, source.replace("        run: exit 1\n", "        run: exit 0\n")
			, source.replace("    steps:\n"
				, "    continue-on-error: true\n    steps:\n")
			, source.replace("    steps:\n"
				, "    continue-on-error: ${{ true }}\n    steps:\n")
			, source.replace(`  ${lane.job}:\n`
				, `  ${lane.job}:\n    if: github.event_name != 'pull_request'\n`)
			, source.replace(`          ${lane.acceptanceCommand}\n`
				, "          true\n")
			, source.replace(`          name: ${lane.artifactName}\n`
				, "          name: forged-${{ github.sha }}\n")
			, source.replace(`            ${lane.artifactPaths[0]}\n`, "")
		];
		if(lane.kind === "measurement")
		{
			mutations.push(source.replace("          filter: blob:none\n", ""));
			mutations.push(source.replace("sparse-checkout-cone-mode: false", "sparse-checkout-cone-mode: true"));
			mutations.push(source.replace("            !/docs/evidence/*\n", ""));
			mutations.push(source.replace("            /docs/evidence/*/index.json\n", ""));
			mutations.push(source.replace("            /docs/evidence/*.md\n", "            /docs/evidence/\n"));
			if(lane.id === "php-wasm-callback-entry")
				mutations.push(source.replace("/build-0/model.json", "/build-1/model.json"));
			mutations.push(source.replace("  workflow_call:\n", ""));
			mutations.push(source.replace("      fail-fast: false\n"
				, "      fail-fast: true\n"));
			mutations.push(lane.maxParallel === lane.cells
				? source.replace("      fail-fast: false\n", "      fail-fast: false\n      max-parallel: 2\n")
				: source.replace(`      max-parallel: ${lane.maxParallel}\n`
					, `      max-parallel: ${lane.maxParallel + 1}\n`));
			mutations.push(source.replace("      matrix:\n"
				, "      matrix:\n        exclude:\n          - family: nominal-full\n"));
			const first = Object.values(lane.axes)[0][0];
			mutations.push(source.replace(`          - ${first}\n`, ""));
			mutations.push(source.replace(`            build/${lane.id}-failed-deployments/\n`, ""));
			mutations.push(source.replace(
				`          LEAN_BRIDGE_PHP_WASM_FAILED_DEPLOYMENTS: build/${lane.id}-failed-deployments\n`, ""));
		}
		if(lane.focus !== null)
		{
			// Every recorded caller input and focus edit is exact.
			mutations.push(source.replace(lane.focus.call, ""));
			mutations.push(source.replace("        default: false\n"
				, "        default: true\n"));
			for(const [focused] of lane.focus.edits)
				mutations.push(source.replace(focused, () => focused.replace("${{ "
					, "${{ github.event_name == 'schedule' || ")));
		}
		if(/^ {8}continue-on-error: true$/mu.test(source))
		{
			// A focused stage must stay gated, and its failure must stay fatal.
			mutations.push(source.replace(/^ {8}if: inputs\.[a-z_]+\n/mu, ""));
			mutations.push(source.replace(/( && steps\.[a-z_]+\.outcome )!= 'success'/u
				, "$1== 'failure'"));
			mutations.push(source.replace(/^( {8}if: always\(\) && inputs\.[a-z_]+ && steps\.[a-z_]+\.outcome != 'success'\n {8}run: exit )1$/mu
				, "$10"));
		}
		for(const [index, changed] of mutations.entries())
		{
			assert.notEqual(changed, source, `${lane.id} mutation ${index}`);
			assert.throws(() => assertPhpWasmRefinementCiWorkflow(lane, changed)
				, undefined, `${lane.id} mutation ${index}`);
			controls++;
		}
	}
	for(const path of phpWasmCandidateReplays)
	{
		const source = await readFile(path, "utf8");
		const mutations = [
			source.replace("on: create\n", "on: [create, push]\n")
			, source.replace("on: create\n"
				, "on:\n  create:\n  schedule:\n    - cron: \"17 21 * * 1\"\n")
			, source.replace("  contents: read\n", "  contents: write\n")
			, source.replace("      github.event.ref_type == 'tag' && (\n"
				, "      github.event.ref_type != 'branch' && (\n")
			, source.replace(", github.sha)", ", 'main')")
			, source.replace("github.sha))\n"
				, "github.sha) ||\n      github.event_name == 'push')\n")
			, source.replace("    steps:\n"
				, "    continue-on-error: true\n    steps:\n")
			, source.replace("          persist-credentials: false\n"
				, "          persist-credentials: true\n")
		];
		for(const [index, changed] of mutations.entries())
		{
			assert.notEqual(changed, source, `${path} mutation ${index}`);
			assert.throws(() => assertPhpWasmCandidateReplay(changed)
				, undefined, `${path} mutation ${index}`);
			controls++;
		}
	}
	assert.equal(controls, 519);
	t.diagnostic(`${controls} workflow suppression controls`);
});
