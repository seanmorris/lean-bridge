import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkRecursivePacketCapture} from "../scripts/lib/repaired-recursive-packet-build.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {recursiveReviewedIr} from "./helpers/recursive-fixture.mjs";
import {stockPortableProgram} from "../scripts/lib/stock-portable-caller.mjs";
import {originalPacketControl} from "../scripts/lib/repaired-packet-installs.mjs";
const history=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/portable-recursive-field.json",import.meta.url)));
const hash=v=>sha256(canonicalJson(v)),review=recursiveReviewedIr();
test("recursive stock consumers select the exact original and boundary programs for each public package",async()=>{
	for(const host of ["python","ruby","rust"]){
		const {source,bounds,policy}=await stockPortableProgram("recursive",host,p=>readFileSync(new URL("../"+p,import.meta.url)));
		const [old]=history.suites.recursive.records["ordinary-source"].first.trial.clients[host];
		assert.deepEqual([sha256(source),sha256(bounds)],[old.source,old.bounds]);
		assert.deepEqual([policy.module,policy.success,policy.checks],["lean_recursive","recursive-packet",2]);
		assert.equal(typeof policy.checkInstalledRust,host==="rust"?"function":"undefined");
	}
});
test("the six-case recursive history cannot substitute for either eighteen-case flat-packet history",()=>{
	const raw=readFileSync(new URL("../docs/evidence/candidate-226b7fe8/portable-recursive-field.json",import.meta.url));
	assert.deepEqual(originalPacketControl(raw,"recursive"),history);
	assert.throws(()=>originalPacketControl(raw,"aliases"));assert.throws(()=>originalPacketControl(raw,"variants"));
});
function fixture(route="reviewed-ir",pass="first"){
	const release=history.suites.recursive.records[route][pass].trial.release;
	const config={schemaVersion:1,modules:["Recursive"],targets:Object.fromEntries(["pypi","rubygems","cargo"].map(t=>[t,{name:"recursive-api",version:"1.0.0"}])),...route==="ordinary-source"?{exports:review.declarations.map(d=>d.source.declaration)}:{}};
	return {c:{product,route,pass,project:hash("project/"+route+pass),output:hash("output/"+route+pass),cache:{policy:"off",directory:null},targets:["pypi","rubygems","cargo"],config:hash(config),review:route==="reviewed-ir"?hash(review):null,tree:release.sourceTree,binding:release.binding,model:release.model,receipt:release.receipt,archives:release.archives},args:{route,pass,config,review,release}};
}
test("recursive field captures require four genuinely distinct uncached compiler invocations",()=>{
	const roots=new Set();for(const route of ["ordinary-source","reviewed-ir"])for(const pass of ["first","second"]){const {c,args}=fixture(route,pass);checkRecursivePacketCapture(c,{...args,roots});}
	assert.equal(roots.size,8);const {c,args}=fixture();assert.throws(()=>checkRecursivePacketCapture(c,{...args,roots}));
});
for(const [name,edit] of Object.entries({
	"historical compiler":c=>c.product=history.candidate,
	"wrong author route":c=>c.route="ordinary-source",
	"warm cache":c=>c.cache.policy="read-write",
	"unrecorded cache directory":c=>c.cache.directory="/tmp/cached",
	"different configuration":c=>c.config="0".repeat(64),
	"missing review":c=>c.review=null,
	"wrong source tree":c=>c.tree="0".repeat(64),
	"wrong binding model":c=>c.binding="0".repeat(64),
	"different receipt":c=>c.receipt="0".repeat(64),
	"missing Ruby target":c=>c.targets.splice(1,1),
	"different wheel":c=>c.archives={...c.archives,pypi:{...c.archives.pypi,sha256:"0".repeat(64)}}
}))test("reject recursive packet capture with "+name,()=>{const {c,args}=fixture();edit(c);assert.throws(()=>checkRecursivePacketCapture(c,{...args,roots:new Set()}));});
