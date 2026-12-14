/** @file Reopen both exact CPAN distributions and independently regenerate the shipped checked-callback XS and Perl facade. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {generatePerlBindingPackage} from "../../src/backends/perl/generate.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {requireProofPerlVariants} from "./candidate-perl-proof.mjs";
import {checkPerlCheckedModel,perlCheckedContracts} from "./perl-checked-contract.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Verify every archive byte, all four prepared ABI variants, complete namespaces and generated public API without loading native code.
 *
 * @param handoff - One exact component/runtime package set.
 * @param data - Actual compiled model, native component, configuration and package receipt.
 * @param kind - Fin or Subtype callback family.
 * @param route - Ordinary or independently reviewed author.
 */
export async function openStockPerlChecked(handoff,data,kind,route)
{
	const spec=perlCheckedContracts()[kind],pin=spec.releases[route],{receipt,model,component,configuration}=data;checkPerlCheckedModel(model,kind,route);assert.deepEqual([hash(receipt),hash(configuration),hash(component)],[pin.receipt,pin.configuration,pin.component]);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.deepEqual(component.modelSha256,pin.model);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);const roles={};for(const p of receipt.packages)
	{
		const original=pin.original.packages[p.role];assert.deepEqual([p.name,p.version,p.requires,p.runtimeIdentity,p.artifacts],[original.name,original.version,original.requires,original.runtime,[original.archive]]);const a=p.artifacts[0],raw=await readFile(join(handoff,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);const members=readClosedPackageTarGz(raw,{root: p.name+"-"+p.version}),mr=members.get("lean-bridge-package.json"),manifest=JSON.parse(mr);assert.equal(mr.toString(),canonicalJson(manifest));assert.deepEqual([...members.keys()].sort(),[...Object.keys(manifest.files),"lean-bridge-package.json"].sort());assert.equal(hash(manifest),original.manifest);assert.equal(hash(manifest.files),original.fileSet);assert.deepEqual([manifest.module,manifest.distribution,manifest.version,manifest.nativeRuntimeIdentity],[p.role==="runtime"?"LeanBridge::Runtime":model.moduleName,p.name,p.version,p.runtimeIdentity]);requireProofPerlVariants(manifest);const files={};for(const [name,b] of members)
		{
			if(name!=="lean-bridge-package.json")assert.equal(sha256(b),manifest.files[name],name);files[name]={bytes: b.length,sha256: sha256(b)};if(name.endsWith(".so"))
			{assert.deepEqual([...b.subarray(0,6)],[127,69,76,70,2,1]);assert.equal(b.readUInt16LE(18),62);}
		}
		if(p.role==="component")
		{
			assert.deepEqual(JSON.parse(members.get("model.json")),model);assert.deepEqual(JSON.parse(members.get("native-component.json")),component);assert.deepEqual(JSON.parse(members.get("binding-ir.json")),model.bindingIr);for(const [name,source] of Object.entries(generatePerlBindingPackage(model,{...component,runtimeIdentity: manifest.runtimeIdentity})))
			{
				const expected=name.endsWith(".pm")?source.replace("our $VERSION = '0.001';","our $VERSION = '"+manifest.version+"';").replace("use LeanBridge::Runtime;","use LeanBridge::Runtime;\ndie \"Incompatible shared Lean runtime package version\\n\" unless $LeanBridge::Runtime::VERSION eq '"+manifest.runtimeVersion+"';"):source;assert.equal(members.get(name).toString(),expected,name);
			}assert.equal(sha256(members.get("lib/"+model.moduleName.replaceAll("::","/")+"/native/"+component.library)),component.nativeLibrary.sha256);
		}else
		{assert.equal(sha256(members.get("lib/LeanBridge/Runtime/runtime.json")),p.runtimeIdentity);assert.equal(sha256(members.get("lib/LeanBridge/Runtime/binding.json")),manifest.runtimeIdentity);}const meta=JSON.parse(members.get("META.json"));for(const phase of ["configure","runtime"])assert.equal(meta.prereqs[phase].requires["LeanBridge::Runtime"],p.role==="component"?"== "+manifest.runtimeVersion:undefined);roles[p.role]={manifest,files};
	}assert.deepEqual(receipt.packages.find(p=>p.role==="component").requires,[{ecosystem: "cpan",name: "LeanBridge-Runtime",version: roles.runtime.manifest.version}]);assert.deepEqual([roles.component.manifest.runtimeIdentity,roles.component.manifest.runtimeVersion],[roles.runtime.manifest.runtimeIdentity,roles.runtime.manifest.version]);return {facts: {kind,route,receipt: pin.receipt,model: pin.model,component: pin.component,binding: pin.original.binding,tree: spec.authors[route].tree,nativeRuntime: pin.original.runtime,perlRuntime: roles.runtime.manifest.runtimeIdentity},roles};
}
