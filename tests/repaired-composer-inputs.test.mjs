/** @file The repaired Composer qualification must use the public programs exercised by the earlier release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {composerInputPins,composerInputs} from "../scripts/lib/repaired-composer-inputs.mjs";
const earlier=JSON.parse(readFileSync(new URL("../docs/evidence/successor-c601940/native-php-corpus-hosted.json",import.meta.url)));
test("all six Composer suites reconstruct the original caller and request on both author routes",async()=>{
	assert.deepEqual(Object.keys(composerInputPins).sort(),Object.keys(earlier.suites).sort());
	for(const [slug,s] of Object.entries(earlier.suites))
	{
		const {identity,clients}=await composerInputs(process.cwd(),slug);
		assert.equal(identity,sha256(canonicalJson({test: s.test,source: s.source,routes: s.rows.map(r=>({path: r.path,sources: r.facts.sources,request: r.facts.request}))})));
		for(const r of s.rows)
		{
			const c=clients[r.path];assert.equal(sha256(c.request),r.facts.request);
			assert.notEqual(c.callers.weak,c.callers.strict);
			for(const mode of ["weak","strict"])assert.equal(sha256(c.callers[mode]),r.facts.sources[mode]);
		}
	}
	await assert.rejects(composerInputs(process.cwd(),"php-wasm"));
});
