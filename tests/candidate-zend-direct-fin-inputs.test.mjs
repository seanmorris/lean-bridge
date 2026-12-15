/** @file Require independent wasm32 PHP results in Node and the browser for every arrangement and loading mode. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {mkdtemp,mkdir,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {checkFinHandoffTree} from "../scripts/lib/candidate-direct-fin-host-replay.mjs";
import {zendFinPhases} from "../scripts/lib/candidate-zend-direct-fin-replay.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";
import {zendDirectFinObserved,zendFinArchives,zendFinBoundary,zendFinBoundarySource,zendFinOriginal,zendFinTuples,repairedZendFinSources} from "../scripts/lib/candidate-zend-direct-fin.mjs";
import {signatureSourceChange} from "../scripts/lib/repaired-zend-signature-build.mjs";
test("the repaired wasm32 Fin inputs permit only the reviewed helper and pkg-config support changes",()=>{
	const r=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/zend-direct-fin.json",import.meta.url)));
	const [helper,,current]=signatureSourceChange,extra="tests/helpers/pkg-config-arguments.mjs",old=r.routes["ordinary-source"].group.sources;
	const sources={...old,[helper]: current,[extra]: "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"};
	assert.match(repairedZendFinSources(sources),/^[a-f0-9]{64}$/u);assert.throws(()=>repairedZendFinSources(old));
	for(const edit of [s=>s[extra]="0".repeat(64),s=>s[helper]="0".repeat(64),s=>s["tests/fixtures/onboarding/native-fin/NativeFin.lean"]="0".repeat(64),s=>s["unreviewed.lean"]="0".repeat(64)])
{
		const v={...sources};edit(v);assert.throws(()=>repairedZendFinSources(v));
}
});
test("wasm32 libraries must load in the recorded phase and their browser requests must match deployed bytes",()=>{
	const libs={"runtime.so": {bytes: 8,sha256: "a".repeat(64)},"component.so": {bytes: 9,sha256: "b".repeat(64)}};
	const paths=["browser.mjs","driver.mjs","bundled/consumer.mjs","node_modules/php-wasm/PhpWeb.mjs","request-embedded.json","weak.php","node_modules/php-wasm/php.wasm"];
	const deployment={...Object.fromEntries(paths.map((s,i)=>[s,{bytes: i+1,sha256: String(i).repeat(64)}])),...libs};
	const row={realm: "chromium",loading: "lazy",mode: "weak",phases: ["ready","autoload","invalid","complete"].map(stage=>({stage,libraries: stage==="complete"?Object.keys(libs):[]})),requests: Object.entries(deployment).map(([path,v])=>({path,...v}))};
	zendFinPhases(row,libs,deployment);
	for(const edit of [v=>{v.loading="startup";},v=>{v.phases[0].libraries.push("runtime.so");},v=>{v.requests.pop();},v=>{v.requests[0].bytes++;}])
{
		const changed=structuredClone(row);edit(changed);assert.throws(()=>zendFinPhases(changed,libs,deployment));
}
});
test("the Fin replay walks every level of PHP-Wasm's nested archive tree",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"fin-handoff-"));t.after(()=>rm(dir,{recursive: true}));
	const prefix="packages/php-wasm/archives/",paths=["package-set-receipt.json","package-set-receipt.json.sha256",...["component.tgz","runtime.tgz","api.zip"].map(s=>prefix+s)];
	await mkdir(join(dir,prefix),{recursive: true});for(const p of paths)await writeFile(join(dir,p),"");
	await checkFinHandoffTree(dir,paths);await assert.rejects(checkFinHandoffTree(dir,[...paths,"../outside"]));
	await mkdir(join(dir,"packages/other"));await assert.rejects(checkFinHandoffTree(dir,paths));await rm(join(dir,"packages/other"),{recursive: true});
	await writeFile(join(dir,prefix,"other.zip"),"");await assert.rejects(checkFinHandoffTree(dir,paths));
});
test("both PHP-Wasm callers need all 12 installed arrangements, not merely an equal check count",()=>{
	const rows=[["original",zendFinOriginal],["boundary",zendFinBoundary]].map(([id,source])=>({id,source,record: "a".repeat(64),executions: zendFinTuples.map(at=>({at,observation: {checks: id==="original"?2028:14,word_bits: 32,php: "8.4.1",...id==="boundary"?{boundary: portableFinOutput}:{}}}))}));
	const client={archives: {},rows};assert.equal(zendDirectFinObserved("php-wasm",client).observations.length,2);
	for(const edit of [c=>{c.rows[1].executions.shift();},c=>{c.rows[0].executions[2].at=c.rows[0].executions[0].at;},c=>{c.rows[1].executions[0].observation.word_bits=64;},c=>{delete c.rows[1].executions[8].observation.boundary;}])
	{const other=structuredClone(client);edit(other);assert.throws(()=>zendDirectFinObserved("php-wasm",other));}
});
test("standalone Composer API and npm component both resolve the exact wasm32 runtime",()=>{
	const row=(role,ecosystem,name)=>({role,ecosystem,name,version: "1.0.0",target: "php-wasm",artifacts: [{path: role}]});
	const runtime=row("runtime","npm","@lean-bridge/php-wasm-copied-runtime"),component=row("component","npm","lean-bridge-native-fin-wasm"),api=row("api","composer","lean-bridge-native-fin/wasm"),coord=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});
	runtime.requires=[];component.requires=[coord(runtime)];api.requires=[coord(runtime),coord(component)];
	assert.deepEqual(zendFinArchives([api,runtime,component]),{api: api.artifacts[0],runtime: runtime.artifacts[0],component: component.artifacts[0]});api.requires.pop();assert.throws(()=>zendFinArchives([api,runtime,component]));
	const src=readFileSync("tests/fixtures/candidate-direct-fin/bounds-php-wasm.php");assert.equal(zendFinBoundarySource(src,"weak"),src.toString());
	assert.equal(zendFinBoundarySource(src,"strict").replace("strict_types=1","strict_types=0"),src.toString());assert.throws(()=>zendFinBoundarySource(src,"native"));
});
