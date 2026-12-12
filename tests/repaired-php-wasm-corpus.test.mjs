/** @file Installed PHP-Wasm observations must come from all six exact repaired deliveries. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {repairedPhpWasmInventory} from "../scripts/lib/repaired-php-wasm-deliveries.mjs";
const read=s=>readFileSync(new URL("../docs/evidence/"+s+"/php-wasm-corpus-hosted.json",import.meta.url));
const prior=read("successor-c601940"),current=read("package-repair-f3376a0");
test("twelve PHP-Wasm deliveries retain installed behavior when the API and component packages change",()=>{
	assert.equal(sha256(current),"6b8c44336572a0ef0a36b0e5c35cbc957843410212cef770c7835e3059a65c3f");
	const b=JSON.parse(current),p=JSON.parse(prior);assert.equal(repairedPhpWasmInventory(prior,b).length,270);
	assert.equal(b.deliveries.length,12);
	for(const {slug,route,changed} of b.deliveries)
	{
		assert.deepEqual(changed,["graph","packages","receipt","set"]);
		const row=bundle=>bundle.suites[slug].hosted.rows.find(r=>r.path===route);
		const changedRoles=row(b).packages.filter((pkg,i)=>pkg.artifacts[0].sha256!==row(p).packages[i].artifacts[0].sha256).map(x=>x.role);
		assert.deepEqual(changedRoles,["api","component"]);
	}
});
test("reject swapped uploads, missing modes, different callers, graph substitutions, and unobserved positions",()=>{
	for(const change of [
		b=>{b.suites.aliases.hosted.hosted=b.suites.variants.hosted.hosted;}
		, b=>{b.suites.variants.hosted.log="0".repeat(64);}
		, b=>{b.suites.collections.install.routes["ordinary-source"].runs.pop();}
		, b=>{b.suites.compounds.install.routes["reviewed-ir"].callers["strict.php"]="0".repeat(64);}
		, b=>{b.suites.callables.install.routes["ordinary-source"].graph.direct.runtime="1.0.0";}
		, b=>{b.suites.aliases.positions.push("php-wasm/fin/ordinary-source/field");}
		, b=>{b.deliveries[0].changed=[];}
		, b=>{b.positions.pop();}
		, b=>{delete b.suites.variants;}
	]){const b=JSON.parse(current);change(b);assert.throws(()=>repairedPhpWasmInventory(prior,b));}
	assert.throws(()=>repairedPhpWasmInventory(prior,JSON.parse(prior)));
});
