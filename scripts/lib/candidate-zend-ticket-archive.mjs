/** @file Reconstruct the author and regenerate the three release archives from the archived compiled inputs. */
import assert from "node:assert/strict";
import {mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {ticketTrees} from "./candidate-zend-ticket-reports.mjs";

const source="fdb8e52e99f89ccd512c93d60c3d37f1aefe75c66454e55cb6ceb345db655d92",review="76a1c0991918e86e8b4d81760a71306c10ace3d322b0af22c6b4290d0e7c2241";
const profile="php-wasm-copied-v1";
const compiled=async(bytes,root)=>{
	const entries=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
	await mkdir(root);
	for(const [n,buf] of entries)if(n.startsWith("compiled/"))
	{
		const p=join(root,n.slice("compiled/".length));await mkdir(dirname(p),{recursive: true});await writeFile(p,buf,{flag: "wx"});
	}
	return entries;
};
/**
 * Compare an archived build against the immutable candidate's author fixture and package builder.
 *
 * @param base - Original extracted build.
 * @param route - Ordinary source or reviewed IR.
 * @param load - Import relative to the checked-out producer commit.
 * @param leanPrefix - Lean toolchain matching the producer.
 * @param scratch - Empty private directory for this build.
 */
export async function reprojectTicket(base,route,load,leanPrefix,scratch)
{
	assert.ok(Object.hasOwn(ticketTrees,route));
	const {prepareStagedQuoteProject,checkTicketExchangePositions}=await load("tests/helpers/staged-quote-project.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const expected=join(scratch,"expected"),project=join(base,"project");
	await mkdir(expected);await prepareStagedQuoteProject(expected,route,"php-wasm",{ticketExchange: true});
	const names=(await readdir(expected)).sort();assert.deepEqual((await readdir(project)).sort(),names);
	for(const n of names)assert.deepEqual(await readFile(join(project,n)),await readFile(join(expected,n)),n);
	const tree=(await inspectLeanProject(project)).sourceTreeSha256;
	assert.equal(tree,ticketTrees[route]);assert.equal(sha256(await readFile(join(project,"Owned.lean"))),source);
	const cfg=await readFile(join(project,"lean-bridge.exports.json"),"utf8"),settings=JSON.parse(cfg).targets["php-wasm"];
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const release=join(base,"release"),{receipt: r,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
	assert.equal(r.source.treeSha256,tree);assert.deepEqual(r.component,{name: "tariff-quotes",id: "tariff-quotes@1.0.0",version: "1.0.0"});
	const files=names.map(n=>"project/"+n).concat(["build.json","release/package-set-receipt.json","release/package-set-receipt.json.sha256"]);
	const bytes={},archives={};
	for(const p of r.packages)
	{
		assert.deepEqual([p.profile,p.target,p.artifacts.length],[profile,"php-wasm",1]);assert.ok(!Object.hasOwn(bytes,p.role));
		const [a]=p.artifacts;bytes[p.role]=await readFile(join(release,a.path));
		archives[p.role]=sha256(bytes[p.role]);assert.deepEqual([archives[p.role],bytes[p.role].length],[a.sha256,a.bytes]);files.push("release/"+a.path);
	}
	assert.deepEqual(Object.keys(archives).sort(),["api","component","runtime"]);
	const componentRoot=join(scratch,"component"),runtimeRoot=join(scratch,"runtime"),outputRoot=join(scratch,"rebuilt");
	const pkg=await compiled(bytes.component,componentRoot),rt=await compiled(bytes.runtime,runtimeRoot);
	const model=JSON.parse(pkg.get("compiled/model.json")),ir=JSON.parse(pkg.get("compiled/binding-ir.json")),info=JSON.parse(pkg.get("compiled/php-wasm-component.json"));
	checkTicketExchangePositions(ir);assert.deepEqual(ir,model.bindingIr);
	assert.deepEqual([model.schemaVersion,model.pointerBits,model.profile,model.exports.length],[7,32,profile,10]);
	const id=model.sourceIdentity;assert.deepEqual([id.leanCommit,id.sourceTreeSha256,id.exportConfigurationSource],["f3b06c705e6c85f5314019d5d3baab0fec5b580c",tree,cfg]);
	assert.deepEqual(id.modules.map(m=>[m.module,m.source.sha256]),[["Owned",source]]);
	assert.equal(id.reviewedBindingIr?.sourceSha256??null,route==="reviewed"?review:null);
	if(route==="reviewed")assert.equal(id.reviewedBindingIr.source,await readFile(join(expected,"api.binding-ir.json"),"utf8"));
	assert.equal(sha256(pkg.get("compiled/model.json")),info.modelSha256);
	assert.equal(sha256(pkg.get("compiled/"+info.library)),info.wasmLibrary.sha256);
	assert.deepEqual(r.profiles,[{id: profile,bindingIrSha256: info.bindingIrSha256,runtimeIdentity: info.runtimeIdentity}]);
	const packing=JSON.parse(rt.get("runtime-identity.json")).packing;assert.equal(packing.nodeVersion,process.versions.node);
	const {buildPhpWasmCopiedPackages}=await load("src/release/php-wasm-copied-package.mjs");
	const {report}=await buildPhpWasmCopiedPackages({componentRoot,runtimeRoot,outputRoot,leanPrefix,npmSettings: settings.npm,composerSettings: settings.composer});
	assert.deepEqual([report.archives.length,report.runtimeIdentity],[3,info.runtimeIdentity]);
	for(const p of r.packages)
	{
		const [a]=report.archives.filter(v=>v.name===p.name);assert.ok(a,p.role);
		assert.deepEqual(await readFile(join(outputRoot,"archives",a.archive)),bytes[p.role],p.role+" archive differs");
	}
	const fact={candidate: corpusCandidate,route,source,tree,receipt: result.receiptSha256,archives};
	assert.deepEqual(JSON.parse(await readFile(join(base,"build.json"))),fact);
	return {
		files
		, packing
		, row: {
			...fact
			, review: route==="reviewed"?review:null
			, model: info.modelSha256
			, binding: info.bindingIrSha256
			, wasm: info.wasmLibrary.sha256
			, runtime: info.runtimeIdentity
			, loader: report.loaderIdentity
		}
	};
}
