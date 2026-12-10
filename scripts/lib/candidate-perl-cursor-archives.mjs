/** @file Authenticate the synchronous Dials release before giving the two archives to any interpreter. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dialsSites,perlDialsReviewSha} from "./candidate-dials.mjs";
import {perlCursorTrees} from "./candidate-perl-immediate.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {workerInstallerText} from "./candidate-perl-worker-contract.mjs";

/**
 * Inspect both distributions and tie their public interface to the selected input.
 *
 * @param dir - Verified handoff directory.
 * @param route - Ordinary or reviewed author route.
 * @param inputs - Independently staged candidate and known binding IR.
 * @param templates - Frozen installer and wire header.
 */
export async function inspectPerlCursorHandoff(dir,route,inputs,templates)
{
	const {load,independentReview}=inputs,reviewed=route==="reviewed-ir";
	assert.ok(Object.hasOwn(perlCursorTrees,route));
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const {verifyPerlIOFiles}=await load("src/backends/perl/sync-io.mjs");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const ir=await readFile(join(dir,"binding-ir.json")),ev=await readFile(join(dir,"host-export-evidence.json"));
	assert.equal(sha256(ir),perlDialsReviewSha);assert.equal(ir.toString(),canonicalJson(independentReview));
	assert.equal(await readFile(join(dir,"lean-bridge.exports.json"),"utf8"),canonicalJson(inputs.configs[route]));
	const reviewPath=join(dir,"dials.binding-ir.json");
	if(reviewed)assert.deepEqual(await readFile(reviewPath),ir);else await assert.rejects(readFile(reviewPath),{code: "ENOENT"});
	const e=JSON.parse(ev),binding=hashBindingIr(independentReview);
	assert.deepEqual([e.selection.synchronousIO,e.selection.taskExports,e.selection.asyncIterators],[true,[],[]]);
	assert.deepEqual([e.sourceTreeSha256,receipt.source.treeSha256,e.reviewedSourceSha256],[perlCursorTrees[route],perlCursorTrees[route],reviewed?perlDialsReviewSha:null]);
	assert.equal(receipt.profiles.length,1);const [profile]=receipt.profiles;
	assert.deepEqual([profile.id,profile.bindingIrSha256],["native-perl-io-v1",binding]);
	assert.deepEqual(receipt.packages.map(p=>[p.target,p.role,p.name,p.runtimeIdentity]),[
		["cpan","component","LeanBridge-Dials",profile.runtimeIdentity]
		, ["cpan","runtime","LeanBridge-Runtime",profile.runtimeIdentity]
	]);
	const [comp,rt]=receipt.packages;assert.deepEqual(comp.requires,[{ecosystem: "cpan",name: rt.name,version: rt.version}]);assert.deepEqual(rt.requires,[]);
	const packs={},components={};
	for(const pkg of [rt,comp])
	{
		const role=pkg.role==="runtime"?"Runtime":"Dials";let loader;
		const {manifest,archive}=await verifiedPerlDistribution(dir,pkg,"LeanBridge::Dials",async(files,m)=>{
			if(role==="Runtime")return;
			assert.deepEqual(files.get("binding-ir.json"),ir);assert.deepEqual(files.get("elaboration.json"),ev);
			assert.equal(sha256(templates.header),"44f48af69b652488d93141699025d83a649828a60b5375e19ac5c8774290493f");
			verifyPerlIOFiles(m,files,workerInstallerText(templates.build),templates.header);
			assert.deepEqual([m.syncIO.profile,m.syncIO.bindingIrSha256,m.syncIO.elaborationSha256],["native-perl-io-v1",binding,sha256(ev)]);
			assert.ok(m.syncIO.resourceLedger&&!m.taskDelivery&&!m.hostImports&&!m.ownedValues&&!files.has("task-wire.h"));
			loader=files.get("lib/LeanBridge/Dials.pm");assert.ok(Buffer.isBuffer(loader));
		});
		const [artifact]=pkg.artifacts;components[role]={manifest,archive: join(dir,artifact.path),sha: archive,loader};
		packs[role]={archive,artifact,module: manifest.module
			, manifest: sha256(canonicalJson(manifest)),runtime: manifest.runtimeIdentity
			, variants: manifest.prebuilt.map(v=>({abi: v.abi,sha256: manifest.files[v.path]}))};
	}
	assert.equal(packs.Runtime.runtime,packs.Dials.runtime);
	return {components,fact: {receipt: result.receiptSha256,tree: receipt.source.treeSha256,binding,ir: sha256(ir),elaboration: sha256(ev),sites: dialsSites(independentReview,"cpan"),packs}};
}
