/** @file Bind both archived Composer/Wasmtime builds, their observations and their source models to the original oracle cases. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {basename,join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusLibraries,corpusCases,corpusHostCase} from "../../tests/fixtures/type-corpus/cases.mjs";
import {corpusCaseSupported,validateCorpusObservation} from "../../tests/helpers/type-corpus.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {corpusWitSource} from "../../tests/helpers/type-corpus-wit-source.mjs";
import {componentOracleTargets as targets,replayOraclePackageSet} from "./candidate-oracle-handoff.mjs";
import {componentOracleAgreement} from "./candidate-component-oracle.mjs";

export const componentProduct="c601940973e36c37c08b118f29538180f435b2ae";
/**
 * Require the actual loader location even when both SDKs contain the same bytes.
 *
 * @param q - Independently authenticated package and caller inputs.
 * @param d - Recorded deployment observations.
 * @param identity - Exact producer selection.
 */
export function checkComponentDeployment(q,d,identity)
{
	const {verifier,lib,route}=identity;
	assert.deepEqual([d.product,d.verifier,d.lib,d.route,d.receipt,d.archive,d.caller,d.oracle,d.refusals],[componentProduct,verifier,lib,route,q.copy.receipt,q.copy.archives[1].archive.sha256,sha256(q.source),q.oracle,q.refusals]);
	assert.match(d.binary,/^[0-9a-f]{64}$/u);assert.deepEqual(d.stages.map(s=>s.stage),["installed","relocated","reoccupied"]);
	const libs=Object.fromEntries(Object.entries(q.witManifest.files).filter(([p])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)).map(([p,id])=>[p,id.sha256]));
	assert.equal(Object.keys(libs).length,6);
	for(const s of d.stages)
	{
		const root=s.stage==="installed"?"original":"moved application",providers=Object.fromEntries(Object.keys(libs).map(k=>[k,root+"/"+k]));
		assert.deepEqual(s.providers,providers,"Loader selected a foreign SDK during "+s.stage);
		assert.deepEqual([s.selected,s.results,s.errors,s.observation],[libs,q.expected.results.length,q.expected.errors.length,sha256(canonicalJson(q.expected))]);
	}
}
const pins={
	"shop-ordinary-source": "a1655d0b07ba75d6077ace3c06c3abc35d4ed6a067171d4e7b14d6650f1d414e"
	, "shop-reviewed-ir": "511f47d5e91a9c70620d1853a8d9d5692a895e36f4ea95e0c8456dbbe762cd30"
	, "telemetry-ordinary-source": "52ebdb2b09a9c365001e712e52836bd3201c731769319c20effc4dd6b8b83aa8"
	, "telemetry-reviewed-ir": "3005a1222d4627396d3b0158a73e77b0c8a421d21374d0da90ad98cfe6fb63e6"
};
/**
 * Return deployment inputs only after the package set, component model and observed cases agree.
 *
 * @param root - One original job output.
 * @param lib - Original source library.
 * @param route - Authoring path.
 * @param verifier - Pinned producer workflow revision.
 */
export async function checkComponentOracle(root,lib,route,verifier)
{
	const id=lib+"-"+route;assert.ok(Object.hasOwn(pins,id));
	const old=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/component-oracle-"+id+".json",import.meta.url));
	assert.equal(sha256(old),pins[id]);const prior=JSON.parse(old);
	const r=async(...p)=>readFile(join(root,...p)),raw=await r("runs.json"),runs=JSON.parse(raw),comparison=JSON.parse(await r("comparison.json"));
	assert.deepEqual([comparison.candidate,comparison.verifier,comparison.id,comparison.route,comparison.runs,comparison.oracle],[componentProduct,verifier,lib,route,sha256(raw),prior.oracle]);
	componentOracleAgreement(lib,route,comparison.copies,runs);const [copy]=comparison.copies;
	assert.deepEqual([copy.bindingIr,copy.source,copy.model],[prior.copy.bindingIr,prior.copy.source,prior.copy.model]);
	const l=corpusLibraries.find(x=>x.id===lib),cases=corpusCases(l);let model;
	for(const n of [0,1])
	{
		const dir=join(lib,route,"release-"+n),{receipt,result}=await replayOraclePackageSet(root,join(root,dir),targets);
		const bytes=await r(dir,"model.json");model=JSON.parse(bytes);const cfg=JSON.parse(await r(dir,"lean-bridge.exports.json"));
		assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,sha256(bytes),hashBindingIr(model.bindingIr)],[copy.receipt,copy.source,copy.model,copy.bindingIr]);
		assert.deepEqual(receipt.packages.map(p=>({target: p.target,archive: p.artifacts[0],runtime: p.runtimeIdentity})).sort((a,b)=>a.target.localeCompare(b.target)),copy.archives);
		assert.deepEqual(Object.keys(cfg.targets).sort(),targets);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
		if(route==="reviewed-ir")assert.equal(sha256(await r(dir,"reviewed.binding-ir.json")),model.sourceIdentity.reviewedBindingIr.sourceSha256);
		else assert.deepEqual(cfg.exports,l.operations.map(x=>l.module+"."+x));
	}
	assert.deepEqual((await readdir(join(root,"blobs"))).sort(),copy.archives.map(a=>a.archive.sha256).sort());
	const observations=[],positions=new Set(),source=corpusWitSource(l);let witFiles,witManifest;
	for(const row of runs)
	{
		const php=row.profile==="php-native",entry=copy.archives.find(a=>a.target===row.profile),a=entry.archive,bytes=await r("blobs",a.sha256);
		const files=php?readClosedPackageZip(bytes):readClosedPackageTarGz(bytes,{root: basename(a.path,".tar.gz")});
		const name=php?"lean-bridge/package-receipt.json":"lean-bridge-package.json",ns=php?"lean-bridge/":"share/lean-bridge/";
		const e=php?row.php:row.wit,m=e.packageReceipt;assert.equal(files.get(name).toString(),canonicalJson(m));
		assert.deepEqual([...files.keys()].sort(),[name,...Object.keys(m.files)].sort());
		for(const [p,d] of Object.entries(m.files))
		{const f=files.get(p);assert.deepEqual({bytes: f.length,sha256: sha256(f)},d);}
		assert.equal(sha256(files.get(ns+"component/model.json")),copy.model);assert.deepEqual(JSON.parse(files.get(ns+"component/binding-ir.json")),model.bindingIr);
		assert.equal(sha256(files.get(ns+"runtime.json")),entry.runtime);
		validateCorpusObservation(l,cases,row.oracle,row.observation);
		for(const x of cases)
		{
			const kind=corpusHostCase(x,row.profile).expectation.kind;if(!corpusCaseSupported(l,x,row.profile)||kind==="compile-rejection")continue;
			const o=row.observation.results.find(v=>v.id===x.id);observations.push([row.profile,x.id,o.status]);
			if(!php && kind==="lean-oracle" && o.status==="matched")
				for(const claim of x.coverage)for(const p of claim.positions)positions.add([row.profile,claim.shape,route,p].join("/"));
		}
		if(!php)
		{
			assert.equal(sha256(source),e.sourceSha256);assert.equal(sha256(files.get("component/"+m.name+".wasm")),m.componentSha256);
			witFiles=files;witManifest=m;
		}
	}
	assert.deepEqual(observations,prior.observations);
	const expected=structuredClone(runs[1].observation);delete expected.loadedLibraries;
	const refusals=expected.results.filter(x=>x.status==="rejected-at-compile-time");
	assert.ok(refusals.length && refusals.every(x=>x.diagnostics.length));expected.results=expected.results.filter(x=>x.status!=="rejected-at-compile-time");
	return {source,expected,witFiles,witManifest,copy,oracle: prior.oracle,positions: [...positions].sort(),refusals: refusals.length};
}
