/** @file Bind CPAN proof projection, erased witnesses and both archive roles to a real cold compiler invocation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {repairedPerlProofPins,checkRepairedPerlProofModel} from "./repaired-perl-proof-inputs.mjs";
import {perlFinArchives} from "./candidate-perl-direct-fin.mjs";
import {requireProofPerlVariants} from "./candidate-perl-proof.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Join the actual build capture to its compiler model, witness facts and exact package graph.
 *
 * @param c - Capture from one isolated compiler run.
 * @param d - Decoded manifest, configuration and package evidence.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkRepairedPerlProofCapture(c,d,roots)
{
	const {configuration,manifest: m,receipt: r,model,component: f}=d,{route,pass}=c,pin=repairedPerlProofPins[route];
	assert.ok(pin&&["first","second"].includes(pass));checkRepairedPerlProofModel(model,route);
	const archives=perlFinArchives(r.packages),si=model.sourceIdentity;
	assert.deepEqual(c,{
		product
		, pass
		, route
		, targets: ["cpan"]
		, cache: {policy: "off",directory: null}
		, author: c.author
		, output: c.output
		, tree: pin.tree
		, model: hash(model)
		, binding: model.bindingIrSha256
		, config: pin.config
		, review: route==="reviewed-ir"?repairedPerlProofPins.review:null
		, nativeRuntime: m.nativeRuntimeIdentity
		, perlRuntime: m.runtimeIdentity
		, receipt: hash(r)
		, archives
		, manifest: hash(m)
		, snapshot: pin.snapshot
		, component: f.nativeComponentReceiptSha256});
	assert.equal(hash(configuration),pin.config);assert.equal(hashBindingIr(model.bindingIr),model.bindingIrSha256);
	assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSource,si.exportConfigurationSha256,si.lakeDependencies.snapshotSha256],[pin.tree,canonicalJson(configuration),pin.config,pin.snapshot]);
	assert.equal(si.reviewedBindingIr?.sourceSha256??null,c.review);
	assert.deepEqual([f.modelSha256,f.bindingIrSha256,f.bindingIrFileSha256,f.erasedProofs,f.runtimeParameters],[hash(model),model.bindingIrSha256,hash(model.bindingIr),2,1]);
	assert.deepEqual([m.schemaVersion,m.profile,m.backend,m.component,m.configurationSha256,m.bindingIrSha256,m.reviewedBindingIrSha256??null],
		[1,"native-library-v1","perl",model.component,pin.config,model.bindingIrSha256,si.reviewedBindingIr?.semanticSha256??null]);
	assert.deepEqual(r.profiles,[{id: m.profile,bindingIrSha256: model.bindingIrSha256,runtimeIdentity: m.nativeRuntimeIdentity}]);assert.deepEqual(r.source,{treeSha256: pin.tree});assert.deepEqual(r.component,model.component);
	const component=r.packages.find(p=>p.role==="component"),runtime=r.packages.find(p=>p.role==="runtime");
	assert.deepEqual([component.name,component.version,component.runtimeDelivery,runtime.name,runtime.runtimeDelivery],["LeanBridge-DirectProofErasure","1.000","dependency","LeanBridge-Runtime","provided"]);
	assert.deepEqual(component.requires,[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]);assert.deepEqual(runtime.requires,[]);
	const cm=d.packages.component,rt=d.packages.runtime;
	for(const [pkg,manifest] of [[component,cm],[runtime,rt]])
	{
		requireProofPerlVariants(manifest);assert.deepEqual([manifest.distribution,manifest.version,manifest.nativeRuntimeIdentity,manifest.runtimeIdentity],[pkg.name,pkg.version,m.nativeRuntimeIdentity,m.runtimeIdentity]);
	}
	assert.deepEqual([cm.module,rt.module,cm.runtimeVersion],["LeanBridge::DirectProofErasure","LeanBridge::Runtime",rt.version]);
	assert.deepEqual([cm.files["model.json"],cm.files["binding-ir.json"],cm.files["native-component.json"],rt.files["lib/LeanBridge/Runtime/runtime.json"]],
		[hash(model),hash(model.bindingIr),f.nativeComponentReceiptSha256,m.nativeRuntimeIdentity]);
	assert.equal(m.packages.length,2);
	for(const p of r.packages)
	{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity],["cpan","cpan","native-library-v1",m.nativeRuntimeIdentity]);const a=archives[p.role];
		assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);assert.match(a.sha256,/^[a-f0-9]{64}$/u);
		const found=m.packages.filter(x=>"archives/"+x.archive===a.path);assert.equal(found.length,1);
		assert.deepEqual([found[0].ecosystem,found[0].compilerAccess,found[0].sha256,found[0].runtimeIdentity],["cpan",false,a.sha256,m.runtimeIdentity]);
	}
	for(const root of [c.author,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused Perl proof compiler root");roots.add(root);}
}
