/** @file Authenticate both Composer/WIT package builds against public caller inputs, shipped manifests and the original run. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { checkPhpBuild } from "./candidate-php-corpus.mjs";
import { checkWitBuild } from "./candidate-wit-corpus.mjs";
import { componentFieldHosts } from "./candidate-installed-fields-origin.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

/**
 * The verifier checkout supplies fixture files; authenticate them against Git at the pinned candidate.
 * The deployed PHP modes and assembled WIT source are then checked against the installed reports.
 *
 * @param root - Authenticated original extraction.
 * @param host - Exact profile.
 * @param events - Terminal job log lines with timestamps removed.
 * @param verifier - Hosted producer revision.
 * @param original - Immutable candidate Git blob reader.
 */
export async function replayComponentFields(root,host,events,verifier,original)
{
	assert.ok(Object.hasOwn(componentFieldHosts,host));const suite=componentFieldHosts[host],php=host==="php-native";
	const inputs=php ? ["tests/fixtures/collection-consumers/php.php","tests/helpers/php-collection-fixture.mjs","docs/php.md"] : ["tests/fixtures/collection-consumers/wit-wasi.c","tests/helpers/wit-collection-fixture.mjs","tests/helpers/wit-list-fixture.mjs","tests/fixtures/callable-consumers/wit-component.c","tests/fixtures/list-consumers/wit-wasi.c"];
	const sourceInputs={};for(const p of inputs)
	{const bytes=original(p);assert.deepEqual(await readFile(p),bytes,p);sourceInputs[p]=sha256(bytes);}
	const test=sha256(original("tests/"+suite+".test.mjs")),check=php ? checkPhpBuild : checkWitBuild,first=join(root,"first");
	const routes=await check(first,suite);assert.deepEqual(await check(join(root,"second"),suite,first),routes);
	const raw=await readFile(join(root,"comparison.json"));assert.equal(raw.toString(),canonicalJson({candidate: corpusCandidate,verifier,suite,test,rows: routes}));
	assert.deepEqual(events.filter(l=>l.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	assert.ok(events.some(l=>l.startsWith("Lean (version 4.32.2,") && l.includes("f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
	const originals={};for(const pass of ["first","second"])
	{
		const b=await readFile(join(root,pass,"report.json"));
		originals[pass]={report: sha256(b),tap: sha256(await readFile(join(root,pass,"run.tap")))};
	}
	for(const {facts} of routes)
	{
		const tools=php ? [[facts.host,"/usr/bin/php"],[facts.tool,"/usr/bin/composer"]] : [[facts.compiler,"/usr/bin/cc"],[facts.wasmTools,".toolchains/wasm-tools/bin/wasm-tools"]];
		for(const [hash,path] of tools) assert.equal(events.filter(l=>l===hash+"  "+path).length,1,path);
	}
	return {test,sourceInputs,comparison: sha256(raw),originals,routes};
}
