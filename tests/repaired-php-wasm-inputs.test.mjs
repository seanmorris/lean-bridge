/** @file Repaired-input pinning is grounded in the original component-only installations, not in fixture names. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {phpWasmInputDigest,phpWasmInputPins} from "../scripts/lib/repaired-php-wasm-inputs.mjs";
test("six wasm32 suites require the original test, both PHP modes and both author inputs",()=>{
	const raw=readFileSync(new URL("../docs/evidence/successor-c601940/php-wasm-corpus-hosted.json",import.meta.url));
	assert.equal(sha256(raw),"3dacadf88a3741c6fac713285d66ff9c36e4d5917cf65fe8f9627cae8607f3f2");const {suites}=JSON.parse(raw);
	assert.deepEqual(Object.keys(suites).sort(),Object.keys(phpWasmInputPins).sort());
	for(const [slug,s] of Object.entries(suites))
	{
		const inputs=Object.fromEntries(Object.entries(s.install.routes).map(([k,v])=>[k,Object.fromEntries(Object.entries(v.callers).filter(([f])=>["weak.php","strict.php","request-embedded.json"].includes(f)))]));
		assert.equal(phpWasmInputDigest(slug,s.hosted.test,inputs),phpWasmInputPins[slug]);
		assert.throws(()=>phpWasmInputDigest(slug,s.install.engine,inputs));
		const ordinary=inputs["ordinary-source"];ordinary["strict.php"]=ordinary["weak.php"];assert.throws(()=>phpWasmInputDigest(slug,s.hosted.test,inputs));
	}
});
