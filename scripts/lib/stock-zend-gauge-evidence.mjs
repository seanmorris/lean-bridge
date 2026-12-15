/** @file Require all three complete compiler authors and four fresh stock application installs before admitting two Gauge field positions. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {zendGaugeAuthors,zendGaugeHistory,zendGaugeReference} from "./candidate-zend-gauge-inputs.mjs";
import {zendGaugeInputPins,checkZendGaugeModel,checkZendGaugeBuild} from "./repaired-zend-gauge-build.mjs";
import {repairedGaugeProducer} from "./stock-zend-gauge-origin.mjs";
import {checkStockGaugeInstallation} from "./stock-zend-gauge-results.mjs";
import {checkStockGaugeTrace} from "./stock-zend-gauge-trace.mjs";
const hash=v=>sha256(canonicalJson(v)),identity=b=>({bytes: b.length,sha256: sha256(b)});
export const stockGaugeStagePins={control: "570d95eae3bd9b158f81d02b7b8bbfea224e4f738476190f805457d98f875fa8",repair: "2192029bc629b615203593ceb10295cbc18875d4b5a5be265f58f5c4090ad4b5"};
export const stockGaugeScope="independent-original-and-repaired-standalone-php-wasm-gauge-installations";
/** Read complete genuine compiler packets, including the independent peer, before any installed evidence is considered. */
export function stockGaugeCompilerPackets()
{
	const packet={};for(const mode of ["control","repair"])
	{
		const raw=readFileSync(new URL("../../docs/evidence/package-repair-f3376a0/zend-gauge-compilers-"+mode+".json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),stockGaugeStagePins[mode]);assert.equal(raw.toString(),canonicalJson(v));assert.deepEqual([v.schemaVersion,v.scope,v.product,v.reference],[1,"authenticated-complete-standalone-gauge-compiler-handoffs",mode==="control"?corpusCandidate:workshopPackageProduct,zendGaugeReference]);assert.deepEqual(Object.keys(v.records).sort(),[...zendGaugeAuthors].sort());assert.deepEqual(v.sources,zendGaugeInputPins().sources);packet[mode]=v;
	}return packet;
}
/** Supply independent source/review and trusted analysis helpers without compiling or requiring a producer checkout. */
export function stockGaugeEvidenceInputs()
{
	const reviewRaw=readFileSync(new URL("../../tests/fixtures/candidate-zend-gauge/workshop.binding-ir.json",import.meta.url)),review=JSON.parse(reviewRaw);assert.equal(sha256(reviewRaw),zendGaugeInputPins().review);return {review,reviewRaw,load: p=>import(new URL("../../"+p,import.meta.url))};
}
/**
 * Join complete actual model/native metadata, all captured file identities and each release coordinate.
 *
 * @param actual - Genuine original or repaired closed-handoff inspection.
 * @param release - Independently recorded compiler release summary.
 * @param route - Peer, ordinary or reviewed source author.
 * @param inputs - Full independently reviewed source/ABI model contract.
 */
async function checkHandoff(actual,release,route,inputs)
{
	const {documents,receipt,packages,inventory}=actual,pin=zendGaugeInputPins().authors[route],contract=await checkZendGaugeModel(documents,route,pin.config,inputs);assert.deepEqual([release.identity,release.binding,release.site,release.tree,release.receipt],[contract.identity,contract.binding,contract.site,pin.tree,hash(receipt)]);assert.deepEqual(receipt.source,{treeSha256: pin.tree});assert.deepEqual(receipt.component,documents.api.component);assert.deepEqual(receipt.profiles,[{id: "php-wasm-zend-host-io-v1",bindingIrSha256: contract.binding,runtimeIdentity: release.runtime}]);assert.deepEqual(receipt.packages.map(p=>p.role),["api","component","runtime"]);for(const pkg of receipt.packages)
	{
		assert.equal(pkg.artifacts.length,1);assert.equal(pkg.artifacts[0].sha256,release.archives[pkg.role]);assert.deepEqual({name: pkg.name,version: pkg.version},release.coordinates[pkg.role]);assert.deepEqual([pkg.target,pkg.profile,pkg.runtimeIdentity],["php-wasm","php-wasm-zend-host-io-v1",release.runtime]);assert.deepEqual([packages[pkg.role].name,packages[pkg.role].version],[pkg.name,pkg.version]);assert.deepEqual(inventory[pkg.role][pkg.role==="api"?"composer.json":"package.json"],identity(Buffer.from(canonicalJson(packages[pkg.role]))));
	}for(const [key,path]of Object.entries({api: "metadata/binding-ir.json",evidence: "metadata/compiler.json",build: "metadata/wasm-build.json",hostImports: "metadata/host-imports.json"}))assert.deepEqual(inventory.component[path],identity(Buffer.from(canonicalJson(documents[key]))));assert.equal(packages.runtime.leanBridge.runtimeIdentity,release.runtime);assert.equal(release.coordinates.runtime.version,"0.0.0-abi2."+release.runtime);assert.deepEqual(release.assets,Object.fromEntries([["runtime","internal/main.wasm"],["component","internal/component.wasm"],["broker","internal/host-domain.wasm"]].map(([role,path])=>{const pkg=role==="runtime"?"runtime":"component";return [role,{package: release.coordinates[pkg].name,path,...inventory[pkg][path]}];})));assert.deepEqual([release.assets.component.sha256,release.assets.broker.sha256],[documents.build.componentIntegrity,documents.build.brokerIntegrity]);
}

/**
 * Requalify both actual cold captures and their full recorded handoffs before any field case is admitted.
 *
 * @param row - Genuine complete original/repaired compiler author.
 * @param mode - Original control or repaired product.
 * @param route - Peer, ordinary or reviewed author.
 * @param inputs - Full independently reviewed source/ABI contract.
 * @param roots - Actual source/output identities used by earlier repaired captures.
 */
export async function checkStockGaugeCompiler(row,mode,route,inputs,roots)
{
	assert.ok(zendGaugeAuthors.includes(route));if(mode==="control")
	{
		assert.equal(row.original.cold.length,2);const {pass: first,...a}=row.original.cold[0],{pass: second,...b}=row.original.cold[1];assert.deepEqual([first,second],["first","second"]);assert.deepEqual(a,b);assert.deepEqual(a.release,row.release);for(const actual of row.original.cold)await checkHandoff(actual,row.release,route,inputs);const old=zendGaugeHistory().independent.rows[route];assert.deepEqual([row.release.receipt,row.release.archives,row.release.binding,row.release.identity,row.release.runtime,row.release.site],[old.receipt,old.archives,old.binding,old.identity,old.runtime,old.site]);assert.equal(row.original.observations.length,route==="peer"?0:2);if(route!=="peer")for(const o of row.original.observations)assert.equal(hash(o.installed),zendGaugeHistory().independent.applications[route].report);return;
	}assert.equal(mode,"repair");assert.equal(row.builds.length,2);assert.deepEqual(row.builds[0].data,row.builds[1].data);for(const [i,pass]of ["first","second"].entries())
	{
		const {data,capture,returned}=row.builds[i];assert.deepEqual([capture.route,capture.pass],[route,pass]);await checkZendGaugeBuild(capture,data,inputs,roots);await checkHandoff(data,row.release,route,inputs);assert.deepEqual(returned,{...data.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),capture.output);
	}assert.deepEqual(row.group,{product: workshopPackageProduct,verifier: repairedGaugeProducer.verifier,suite: "gauge",route,sources: {files: zendGaugeInputPins().sources,codeTree: zendGaugeInputPins().codeTree},trials: row.builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});
}

/**
 * Admit precisely two host-object field positions only after complete genuine compiler and installed application evidence passes.
 *
 * @param r - Collected actual original/repaired standalone Gauge installation receipt.
 * @param occupied - Matrix positions already counted by independent evidence.
 */
export async function checkStockGauge(r,occupied=new Set())
{
	const packet=stockGaugeCompilerPackets(),inputs=stockGaugeEvidenceInputs(),roots=new Set();assert.deepEqual([r.schemaVersion,r.scope,r.reference],[1,stockGaugeScope,zendGaugeReference]);for(const mode of ["control","repair"])
	{
		const {records,...authority}=packet[mode],{authors,...actual}=r[mode];assert.deepEqual(actual,{...authority,stage: stockGaugeStagePins[mode]});assert.deepEqual(Object.keys(authors).sort(),["ordinary","reviewed"]);const groups={};for(const route of zendGaugeAuthors)
		{
			const row=records[route];await checkStockGaugeCompiler(row,mode,route,inputs,roots);if(mode==="repair")
			{groups[route]=hash(row.group);assert.deepEqual(row.release,packet.control.records[route].release);assert.deepEqual(row.builds[0].data.documents,packet.control.records[route].original.cold[0].documents);assert.deepEqual(row.builds[0].data.inventory,packet.control.records[route].original.cold[0].inventory);}
		}for(const author of ["ordinary","reviewed"])
		{
			const row=records[author],peer=records.peer,{compiler,peerCompiler,execution,trace}=authors[author];assert.deepEqual([compiler,peerCompiler],[hash(row),hash(peer)]);assert.deepEqual([execution.schemaVersion,execution.scope,execution.author,execution.product,execution.reference,execution.stage,execution.compiler,execution.peerCompiler],[1,"stock-standalone-php-wasm-gauge-author",author,authority.product,zendGaugeReference,stockGaugeStagePins[mode],compiler,peerCompiler]);checkStockGaugeInstallation(execution.stock,row,peer);checkStockGaugeTrace(execution.stock,trace);
		}if(mode==="repair")assert.equal(hash(groups),authority.provenance.comparison.gauge);
	}assert.equal(roots.size,12);return ["ordinary-source","reviewed-ir"].map(route=>{const key=["php-wasm","host-object",route,"field"].join("/");assert.ok(!occupied.has(key),"already counted: "+key);return key;});
}
