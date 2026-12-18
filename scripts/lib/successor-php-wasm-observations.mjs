/** @file Reconcile two independent PHP-Wasm receipts: original PHP calls and a downstream component-only install. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {primitiveFields} from "../../tests/helpers/record-fixture.mjs";
import {directIdentityPositions} from "./candidate-callable-identity.mjs";
import {expectedCallableScopes} from "./candidate-callable-join.mjs";
import {payloadFields} from "./candidate-structured-payload-fields.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {zendPacketKeys} from "./candidate-zend-packet-cells.mjs";
import {successorPhpWasmOrigin} from "./successor-php-wasm-origin.mjs";
import {phpWasmInputPins} from "./repaired-php-wasm-inputs.mjs";

export const phpWasmCorpusUploads={aliases: 16600081625,variants: 16600461208,collections: 16600880685,compounds: 16600381379,callables: 16600855721,"structured-callables": 16600051647};
const paths=["ordinary-source","reviewed-ir"],hash=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const modes=["startup","lazy"].flatMap(l=>["weak","strict"].map(m=>[l,m]));

/**
 * Fail if a second directly requested dependency, a different archive, another caller, or a missing
 * execution found its way into the restore. Multiple runtime configurations prove the same position.
 *
 * @param slug - Suite without its PHP-Wasm prefix.
 * @param r - Hosted provenance and original calls from both authoring routes and builds.
 * @param install - Independent offline restore and relocated calls on the very same archives.
 * @param repaired - Run, job and original upload selected by the repaired archive verifier.
 */
export function phpWasmCorpusPositions(slug,r,install,repaired=null)
{
	assert.ok(Object.hasOwn(phpWasmCorpusUploads,slug));
	const suite="php-wasm-"+slug,lane=successorPhpWasmOrigin(suite,repaired?.run??48931390576,repaired?.job??150494256904,Boolean(repaired));
	const packet=slug==="aliases"||slug==="variants",collections=slug==="collections";
	const {candidate,verifier,test,rows}=r;
	const release=repaired?"repaired":"successor";
	assert.deepEqual([r.schemaVersion,r.scope,candidate,verifier,r.suite],[1,packet?release+"-installed-php-wasm-packet-fields":lane.scope,lane.artifactProduct,lane.verifier,suite]);
	assert.deepEqual([install.scope,install.product,install.verifier,install.suite,install.engine],[release+"-component-only-php-wasm-install",candidate,verifier,suite,copiedEngineIntegrity]);
	if(repaired)
	{
		assert.equal(install.inputIdentity,phpWasmInputPins[slug]);assert.ok(Number.isSafeInteger(repaired.upload)&&repaired.upload>0&&!Object.values(phpWasmCorpusUploads).includes(repaired.upload));
		assert.match(r.hosted.digest,/^sha256:[0-9a-f]{64}$/u);assert.ok(Number.isSafeInteger(r.hosted.bytes)&&r.hosted.bytes>0&&r.hosted.bytes<=lane.maxMiB*2**20);hash(r.log);
	}
	assert.deepEqual([r.run??r.hosted.run,r.job??r.hosted.job,r.hosted.attempt,r.hosted.conclusion,r.hosted.upload],[lane.run,lane.job,1,"success",repaired?.upload??phpWasmCorpusUploads[slug]]);
	const {attempt,upload,digest,bytes}=r.hosted;
	assert.deepEqual(install.hosted,{run: lane.run,job: lane.job,attempt,upload,digest,bytes});
	assert.equal(r.comparison,sha256(canonicalJson({candidate,verifier,suite,test,rows})));assert.equal(install.comparison,r.comparison);
	assert.deepEqual(install.reports,Object.fromEntries(["first","second"].map(p=>[p,r.originals[p].report])));
	assert.deepEqual(rows.map(row=>row.path),paths);assert.deepEqual(Object.keys(install.routes).sort(),paths);
	const claims=new Set(packet?zendPacketKeys(r,slug,lane):[]);
	for(const row of rows)
	{
		const route=row.path,{graph,runs,callers}=install.routes[route],rec=r.routes?.[route]??row.installed;
		const [api,rt,app]=row.packages;assert.deepEqual([api.role,rt.role,app.role],["api","runtime","component"]);
		assert.deepEqual(graph.direct,{[app.name]: app.version});assert.deepEqual(Object.keys(graph.packages).sort(),[rt.name,app.name,"php-wasm"].sort());
		const resolved=graph.packages,engine=resolved["php-wasm"];assert.deepEqual([engine.version,engine.integrity,engine.dependencies],["0.1.0",copiedEngineIntegrity,{}]);
		for(const p of [app,rt])
		{
			const x=resolved[p.name];assert.equal(p.artifacts.length,1);
			assert.deepEqual([x.version,x.archive,x.dependencies],[p.version,p.artifacts[0].sha256,p===app?{[rt.name]: rt.version}:{}]);hash(x.files);
		}
		assert.deepEqual(runs.map(o=>[o.loading,o.mode]),modes);for(const run of runs)hash(run.observed);
		assert.deepEqual(runs,r.embedded[route],"Relocated PHP results disagree with the original embedded calls: "+slug+" "+route);
		const sources=row.packet?.sources??rec.sources,programs=row.packet?.drivers??r.drivers??rec.programs;
		for(const m of ["weak","strict"])assert.equal(callers[m+".php"],sources[m]);
		for(const k of ["driver.mjs","node.mjs"])assert.equal(callers[k],programs[k]);
		assert.ok(rec.checks>0);
		assert.deepEqual(row.calls,["node/embedded","node/composer","chromium/bundled"].flatMap(k=>modes.map(mode=>[...k.split("/"),...mode,rec.checks])));
		const add=(s,p)=>claims.add(["php-wasm",s,route,p].join("/"));
		if(collections)
		{
			assert.deepEqual(row.fields,[...Object.values(primitiveFields),"array","record"]);
			for(const field of row.fields)add(field,"field");
			// copiedRecordShapes and componentRecordFields check both signatures and the actual installed comparisons.
			add("bool","result");add("record","parameter");add("record","result");
		}
		else if(!packet)
		{
			const scope=r.positions.scope.map(s=>[s.shape,s.positions]);assert.deepEqual(scope,expectedCallableScopes(true)[slug]);
			for(const [s,ps] of scope)for(const p of ps)add(s,p);
			if(slug==="callables")
			{
				assert.deepEqual(r.positions.identity,directIdentityPositions);
				for(const [s,v] of Object.entries(r.positions.identity))add(s,v.position);
			}
			if(slug==="structured-callables")
			{
				assert.deepEqual(r.positions.fields,{record: "lean:Structured.Payload",export: "lean:Structured.callRecord",fields: payloadFields});
				for(const {shape} of payloadFields)add(shape,"field");
			}
		}
	}
	return [...claims].sort();
}

/**
 * Both receipts must exist for every original suite. Count a case once even if several restored packages exercise it.
 *
 * @param bundle - Assembled original and downstream observations for the immutable release.
 */
export function phpWasmInventory(bundle)
{
	assert.equal(bundle.scope,"paired-successor-php-wasm-corpus");
	assert.deepEqual(Object.keys(bundle.suites).sort(),Object.keys(phpWasmCorpusUploads).sort());
	const ids=new Set();
	for(const [slug,{hosted,install,positions}] of Object.entries(bundle.suites))
	{
		assert.deepEqual(positions,phpWasmCorpusPositions(slug,hosted,install));
		for(const id of positions)ids.add(id);
	}
	const result=[...ids].sort();assert.deepEqual(bundle.positions,result);return result;
}
