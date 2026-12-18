/** @file Authenticate the two maintained signature fixtures and tie each installed archive to both compiles. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {readFile,realpath} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readExportConfiguration} from "../../src/analyze/export-configuration.mjs";
import {defaultsProduct} from "./successor-native-defaults.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const pins={
	"optional-parameter": ["defaults","c23b1de505a7017c6eb13ce702dedbf147c5a1cdaffeaeb023b976f7c14b8f48"]
	, "direct-proof-erasure": ["proof-sdk","ad10a2590ddf4103722ba13e33a20e9a52d6abdfeada41184feb46ec1ec74763"]
};
/**
 * Authenticate the original optional-parameter or proof-erasure release.
 *
 * @param family - Public signature family selected for this replay.
 */
export async function signatureControl(family)
{
	assert.ok(Object.hasOwn(pins,family));const [stem,sum]=pins[family];
	const raw=await readFile(new URL("../../docs/evidence/successor-c601940/native-"+stem+"-hosted.json",import.meta.url));
	assert.equal(sha256(raw),sum);const ref=JSON.parse(raw);assert.equal(ref.product,defaultsProduct);return ref;
}
/**
 * Verify the signature build options and retain the model and package digests.
 *
 * @param b - Completed compiler result with project and output paths.
 * @param opts - Requested build options before disabling the cache.
 * @param actual - Options actually passed to the compiler.
 */
export async function signatureCapture(b,opts,actual)
{
	assert.deepEqual(actual,{...opts,cache: {policy: "off",directory: null}});const root=await realpath(actual.projectRoot),out=await realpath(actual.outputRoot);
	assert.deepEqual([await realpath(b.project),await realpath(b.output),b.targets,b.profile],[root,out,actual.targets,"native-library-v1"]);
	const rb=await readFile(join(out,"package-set-receipt.json")),receipt=JSON.parse(rb),model=JSON.parse(await readFile(join(out,"native/component/model.json")));
	const cfg=await readExportConfiguration(root);assert.equal(cfg.sha256,b.configurationSha256);assert.equal(cfg.sourceSha256,sha256(await readFile(join(root,"lean-bridge.exports.json"))));
	const tree=receipt.source.treeSha256,binding=model.bindingIrSha256,runtime=b.nativeRuntimeIdentity,review=model.sourceIdentity.reviewedBindingIr;
	assert.deepEqual([tree,b.bindingIrSha256],[model.sourceIdentity.sourceTreeSha256,binding]);
	if(review)
	{assert.equal(review.path,"api.binding-ir.json");assert.equal(review.sourceSha256,sha256(await readFile(join(root,review.path))));}
	const packages=receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);const [a]=p.artifacts;assert.equal(p.runtimeIdentity,runtime);return {name: p.name,version: p.version,profile: p.target,archive: a};});
	assert.deepEqual(packages.map(p=>p.profile),actual.targets);
	assert.deepEqual(b.packages,packages.map(p=>({archive: basename(p.archive.path),name: p.name,version: p.version,bytes: p.archive.bytes,sha256: p.archive.sha256,compilerAccess: false})));
	return {author: sha256(root),output: sha256(out),cache: actual.cache,route: review?"reviewed":"ordinary",tree,binding,runtime,receipt: sha256(rb),review: review?.sourceSha256??null,config: cfg.sourceSha256,packages};
}
/**
 * Check that two fresh builds produced the archives used by each downstream signature trial.
 *
 * @param trials - Independent producer trials for the selected family.
 * @param rows - Recorded observations by author route.
 * @param control - Original installation results used as the comparison baseline.
 */
export function checkSignatureCaptures(trials,rows,control)
{
	const keys=["native","wit"].flatMap(kind=>["ordinary","reviewed"].map(route=>[kind,route]));
	assert.deepEqual(trials.map(t=>[t.kind,t.route]),keys);const roots=new Set(),checked=[];
	assert.deepEqual(rows.map(r=>[r.route,r.profile]),control.rows.map(r=>[r.route,r.profile]));
	for(const {kind,route,builds} of trials)
	{
		const subset=rows.filter(r=>r.route===route&&(r.profile==="wit-wasi")===(kind==="wit"));
		assert.deepEqual(subset.map(r=>r.profile),kind==="wit"?["wit-wasi"]:["c","cpp"]);assert.equal(builds.length,2);
		assert.deepEqual(relocatedBuildFacts(builds[0]),relocatedBuildFacts(builds[1]));
		for(const b of builds)
		{
			for(const p of [b.author,b.output])
			{assert.match(p,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(p),"reused author or output");roots.add(p);}
			assert.equal(b.route,route);assert.deepEqual(b.cache,{policy: "off",directory: null});
			assert.match(b.config,/^[a-f0-9]{64}$/u);if(route==="ordinary")assert.equal(b.review,null);else assert.match(b.review,/^[a-f0-9]{64}$/u);
			assert.deepEqual(b.packages.map(p=>p.profile),subset.map(r=>r.profile));for(const [i,r] of subset.entries())
			{
				const p=b.packages[i];assert.deepEqual([b.tree,b.binding,b.runtime,b.receipt,p.archive],[r.tree,r.binding,r.runtime,r.receipt,r.archive]);
				assert.equal(p.name+"-"+p.version+"-"+p.profile,r.stem);
			}
		}
		for(const r of subset)
		{
			const old=control.rows.find(o=>o.route===route&&o.profile===r.profile);
			for(const k of ["tree","caller","binding","header","stem"])assert.deepEqual(r[k],old[k],k);
			assert.deepEqual(r.summary,{...old.summary,producerCommit: workshopPackageProduct});checked.push(r.profile+"/"+r.route);
		}
	}
	assert.equal(new Set(checked).size,6);assert.equal(roots.size,16);return sha256(canonicalJson(trials));
}
