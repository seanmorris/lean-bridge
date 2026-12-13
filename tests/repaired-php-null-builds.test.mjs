import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpNullBuildControl,checkPhpNullCapture} from "../scripts/lib/repaired-php-null-builds.mjs";

for(const profile of ["php-native","php-wasm"])test(profile+" matches both historical author routes and refuses unrelated helper or capture changes",async()=>{
	const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/php-host-null-"+(profile==="php-native"?"native":"wasm")+".json",import.meta.url));
	const earlier=JSON.parse(raw),inputs={...earlier.inputs,"tests/helpers/copied-fixture-install.mjs":"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"};
	const old=await phpNullBuildControl(profile,inputs);await assert.rejects(phpNullBuildControl(profile,{...inputs,"tests/fixtures/host-null-consumers/php.php":sha256("changed")}));
	for(const r of old.rows){
		const cfg={modules:["HostNullDemo"]},fact={...r,profile:{runtimeIdentity:r.runtime}},roots=new Set();
		const c={profile,route:r.route,tree:r.tree,model:r.model,binding:r.binding,receipt:r.receipt,runtime:r.runtime,config:sha256(canonicalJson(cfg)),
			targets:[profile],review:r.route==="reviewed-ir"?old.reviewSha:null,cache:{policy:"off",directory:null},author:sha256("test:author"),output:sha256("test:output")};
		checkPhpNullCapture(c,profile,fact,cfg,r,roots);assert.equal(roots.size,2);
		assert.throws(()=>checkPhpNullCapture(c,profile,fact,cfg,r,roots));
		for(const delta of [{targets:["npm"]},{config:r.tree},{review:r.model},{model:r.binding},{output:c.author}])assert.throws(()=>checkPhpNullCapture({...c,...delta},profile,fact,cfg,r,new Set()));
	}
});
