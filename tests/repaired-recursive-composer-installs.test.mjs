import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {originalPhpRecursive} from "../scripts/lib/repaired-php-recursive-builds.mjs";
import {checkStockRecursiveComposer,recursiveComposerControlPin} from "../scripts/lib/repaired-recursive-composer-inventory.mjs";
test("the original recursive PHP ZIP must be installed by name, with both strictness modes and matching loaded native bytes",async()=>{
	const history=await originalPhpRecursive(),bytes=await readFile(new URL("../docs/evidence/package-repair-f3376a0/php-recursive-install-control.json",import.meta.url));
	assert.equal(sha256(bytes),recursiveComposerControlPin);const control=JSON.parse(bytes),check=r=>checkStockRecursiveComposer(history,r,"control");check(control);
	for(const mutate of [r=>r.hosted.upload++,r=>r.installs.reverse(),r=>r.installs[1].archive.sha256=r.installs[0].archive.sha256,
		r=>r.installs[0].request=r.installs[1].request,r=>r.installs[0].sources.weak=r.installs[0].sources.strict,
		r=>delete r.installs[0].calls.resolved["brick/math"],r=>r.installs[1].calls.direct["other/component"]="1.0.0",
		r=>delete r.installs[1].calls.observations.relocated.weak,r=>r.installs[1].calls.observations.installed.strict.publicResult="0".repeat(64),
		r=>r.records.rows[0].facts.libraries["other.so"]="0".repeat(64)]){
		const bad=structuredClone(control);mutate(bad);assert.throws(()=>check(bad));
	}
});
