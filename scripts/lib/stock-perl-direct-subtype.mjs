/** @file Reopen the complete original StructuralSubtypes CPAN contract, not the callback fixture or a scalar-only stand-in. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {generatePerlBindingPackage} from "../../src/backends/perl/generate.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkGeneratedPerlSources} from "./candidate-perl-signature-replay.mjs";
import {checkSubtypeDeclaration,directSite} from "./candidate-direct-subtype.mjs";
import {requireProofPerlVariants} from "./candidate-perl-proof.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlDirectSubtypeAuthority="bdb477554302968e7fb930f595729a7a227d9c88898bc9cf2d13cf5611e6b81b";
export const perlDirectSubtypeContractHash="9d5466177a0bf11c3d134d5941f54d5795fecc98c7608eb973471ae4b8148388";
export const perlDirectSubtypeOpenedPins={"ordinary-source": "22026dc2bcc4d76b7f95726ee8a68d650314b53176831a436230ea3401cd4af3","reviewed-ir": "dc15e5746ae2183936db0cf48c7c8e149147ed9a0e9a7fcc98c3130a9b1dfe99"};
/** Read the source-derived full-model/package identities extracted from independently authenticated original builds. */
export function perlDirectSubtypeContracts()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-direct-subtype/contracts.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),perlDirectSubtypeContractHash);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.authority,perlDirectSubtypeAuthority);return v;
}
/** Read the original independent review with all twelve exports and per-site constructors. */
export function perlDirectSubtypeReview()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-direct-subtype/api.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(sha256(raw),perlDirectSubtypeContracts().review);assert.equal(raw.toString(),canonicalJson(ir));checkSubtypeDeclaration(ir);return ir;
}
/**
 * Recheck actual complete metadata rather than supplying a validator with a hand-built model.
 *
 * @param data - Full model, component, configuration, independent review and receipt from the actual build/archive.
 * @param route - Ordinary source or independently reviewed author.
 */
export function checkPerlDirectSubtypeData(data,route)
{
	const contracts=perlDirectSubtypeContracts(),pin=contracts.releases[route];assert.ok(pin);const {model,component,configuration,receipt,review}=data;assert.equal(hash({model,component,configuration,receipt,review}),pin.data);for(const key of ["model","component","configuration","receipt"])assert.equal(hash(data[key]),pin[key]);assert.deepEqual(review,perlDirectSubtypeReview());assert.deepEqual([model.profile,model.schemaVersion,model.moduleName],["native-library-v1",pin.schema,"LeanBridge::StructuralSubtypes"]);assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[pin.tree,pin.configuration,route==="reviewed-ir"?contracts.review:null]);assert.equal(model.sourceIdentity.lakeDependencies,undefined);assert.equal(sha256(model.sourceIdentity.exportConfigurationSource),pin.configuration);assert.equal(model.bindingIrSha256,pin.binding);assert.equal(hashBindingIr(model.bindingIr),pin.binding);assert.equal(reviewedContractDifference(review,model.bindingIr),null);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.equal(component.modelSha256,pin.model);assert.deepEqual(model.exports.filter(e=>e.name==="StructuralSubtypes.scalar").map(e=>e.refinements),[directSite]);return pin;
}
/**
 * Authenticate every tar member, all four prebuilt ABIs, exact dependency, native libraries and regenerated public XS/PM.
 *
 * @param handoff - Exact component/runtime distribution pair.
 * @param data - Actual complete compiler metadata.
 * @param route - Ordinary or independently reviewed author.
 */
export async function openStockPerlDirectSubtype(handoff,data,route)
{
	const pin=checkPerlDirectSubtypeData(data,route),{receipt,model,component}=data,roles={};assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);const runtime=receipt.packages.find(p=>p.role==="runtime");for(const p of receipt.packages)
	{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity],["cpan","cpan","native-library-v1",pin.nativeRuntime]);assert.deepEqual(p.artifacts,[pin.archives[p.role]]);assert.deepEqual(p.requires,p.role==="component"?[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]:[]);const a=p.artifacts[0],raw=await readFile(join(handoff,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");const members=readClosedPackageTarGz(raw,{root: p.name+"-"+p.version}),mr=members.get("lean-bridge-package.json"),m=JSON.parse(mr);assert.equal(mr.toString(),canonicalJson(m));assert.equal(hash(m),pin.manifests[p.role]);assert.deepEqual([...members.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());assert.deepEqual([m.backend,m.ecosystem,m.module,m.distribution,m.version,m.nativeRuntimeIdentity,m.runtimeIdentity],["perl","cpan",p.role==="component"?"LeanBridge::StructuralSubtypes":"LeanBridge::Runtime",p.name,p.version,pin.nativeRuntime,pin.perlRuntime]);assert.equal(m.runtimeVersion,runtime.version);requireProofPerlVariants(m);const files={};for(const [name,b] of members)
		{
			if(name!=="lean-bridge-package.json")assert.equal(sha256(b),m.files[name],name);files[name]={bytes: b.length,sha256: sha256(b)};if(name.endsWith(".so"))validateNativeElf(b);
		}if(p.role==="component")
		{
			assert.deepEqual(JSON.parse(members.get("model.json")),model);assert.deepEqual(JSON.parse(members.get("native-component.json")),component);assert.deepEqual(JSON.parse(members.get("binding-ir.json")),model.bindingIr);checkGeneratedPerlSources(members,m,model,component,p.version,runtime.version,generatePerlBindingPackage);assert.equal(sha256(members.get("lib/LeanBridge/StructuralSubtypes/native/"+component.library)),component.nativeLibrary.sha256);
		}else
		{assert.equal(sha256(members.get("lib/LeanBridge/Runtime/runtime.json")),pin.nativeRuntime);assert.equal(sha256(members.get("lib/LeanBridge/Runtime/binding.json")),pin.perlRuntime);}const meta=JSON.parse(members.get("META.json"));for(const phase of ["configure","runtime"])assert.equal(meta.prereqs[phase].requires["LeanBridge::Runtime"],p.role==="component"?"== "+runtime.version:undefined);roles[p.role]={manifest: m,files};
	}return {facts: {route,tree: pin.tree,model: pin.model,component: pin.component,configuration: pin.configuration,receipt: pin.receipt,binding: pin.binding,nativeRuntime: pin.nativeRuntime,perlRuntime: pin.perlRuntime},roles};
}
