/** @file Reopen the complete original Recursive CPAN contract, not a scalar-only stand-in. */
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
import {checkEnvelope,envelopeModel,envelopeSite} from "./candidate-recursive-envelope.mjs";
import {requireProofPerlVariants} from "./candidate-perl-proof.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlEnvelopeAuthority="0336b071e07cdc7a1ab58e4bbdbe64609f47ba89035f64e5f9a2aca840946f7d";
export const perlEnvelopeContractHash="765eb1c21bf7ca1e26e6efea8748f8914cfd5fa70269407d201599dbdb41528e";
export const perlEnvelopeOpenedPins={"ordinary-source": "6ed07a79d8811a2450fa6cc53b6ffe55cf53ccb0718ac7bbbfbaf258743f57c4","reviewed-ir": "42b8a7ad467355071c3d87b888839b9adbd7501bf6d41f1a46434eadbd25f908"};
/** Read the source-derived full-model/package identities extracted from independently authenticated original builds. */
export function perlEnvelopeContracts()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-envelope/contracts.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),perlEnvelopeContractHash);assert.equal(raw.toString(),canonicalJson(v));assert.equal(v.authority,perlEnvelopeAuthority);return v;
}
/** Read the original independent review with all eighteen exports and recursive constructors. */
export function perlEnvelopeReview()
{
	const raw=readFileSync(new URL("../../tests/fixtures/candidate-perl-envelope/api.binding-ir.json",import.meta.url)),ir=JSON.parse(raw);assert.equal(sha256(raw),perlEnvelopeContracts().review);assert.equal(raw.toString(),canonicalJson(ir));checkEnvelope(ir);return ir;
}
/**
 * Recheck actual complete metadata rather than supplying a validator with a hand-built model.
 *
 * @param data - Full model, component, configuration, independent review and receipt from the actual build/archive.
 * @param route - Ordinary source or independently reviewed author.
 */
export function checkPerlEnvelopeData(data,route)
{
	const contracts=perlEnvelopeContracts(),pin=contracts.releases[route];assert.ok(pin);const {model,component,configuration,receipt,review}=data;assert.equal(hash({model,component,configuration,receipt,review}),pin.data);for(const key of ["model","component","configuration","receipt"])assert.equal(hash(data[key]),pin[key]);assert.deepEqual(review,perlEnvelopeReview());assert.deepEqual([model.profile,model.schemaVersion,model.moduleName],["native-library-v1",pin.schema,"LeanBridge::Recursive"]);assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[pin.tree,pin.configuration,route==="reviewed-ir"?contracts.review:null]);assert.equal(model.sourceIdentity.lakeDependencies,undefined);assert.equal(sha256(model.sourceIdentity.exportConfigurationSource),pin.configuration);assert.equal(model.bindingIrSha256,pin.binding);assert.equal(hashBindingIr(model.bindingIr),pin.binding);assert.equal(reviewedContractDifference(review,model.bindingIr),null);assert.deepEqual(component.sourceIdentity,model.sourceIdentity);assert.equal(component.modelSha256,pin.model);assert.deepEqual(envelopeModel(model,route).sites,envelopeSite);return pin;
}
/**
 * Authenticate every tar member, all four prebuilt ABIs, exact dependency, native libraries and regenerated public XS/PM.
 *
 * @param handoff - Exact component/runtime distribution pair.
 * @param data - Actual complete compiler metadata.
 * @param route - Ordinary or independently reviewed author.
 */
export async function openStockPerlEnvelope(handoff,data,route)
{
	const pin=checkPerlEnvelopeData(data,route),{receipt,model,component}=data,roles={};assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);const runtime=receipt.packages.find(p=>p.role==="runtime");for(const p of receipt.packages)
	{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity],["cpan","cpan","native-library-v1",pin.nativeRuntime]);assert.deepEqual(p.artifacts,[pin.archives[p.role]]);assert.deepEqual(p.requires,p.role==="component"?[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]:[]);const a=p.artifacts[0],raw=await readFile(join(handoff,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");const members=readClosedPackageTarGz(raw,{root: p.name+"-"+p.version}),mr=members.get("lean-bridge-package.json"),m=JSON.parse(mr);assert.equal(mr.toString(),canonicalJson(m));assert.equal(hash(m),pin.manifests[p.role]);assert.deepEqual([...members.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());assert.deepEqual([m.backend,m.ecosystem,m.module,m.distribution,m.version,m.nativeRuntimeIdentity,m.runtimeIdentity],["perl","cpan",p.role==="component"?"LeanBridge::Recursive":"LeanBridge::Runtime",p.name,p.version,pin.nativeRuntime,pin.perlRuntime]);assert.equal(m.runtimeVersion,runtime.version);requireProofPerlVariants(m);const files={};for(const [name,b] of members)
		{
			if(name!=="lean-bridge-package.json")assert.equal(sha256(b),m.files[name],name);files[name]={bytes: b.length,sha256: sha256(b)};if(name.endsWith(".so"))validateNativeElf(b);
		}if(p.role==="component")
		{
			assert.deepEqual(JSON.parse(members.get("model.json")),model);assert.deepEqual(JSON.parse(members.get("native-component.json")),component);assert.deepEqual(JSON.parse(members.get("binding-ir.json")),model.bindingIr);checkGeneratedPerlSources(members,m,model,component,p.version,runtime.version,generatePerlBindingPackage);assert.equal(sha256(members.get("lib/LeanBridge/Recursive/native/"+component.library)),component.nativeLibrary.sha256);
		}else
		{assert.equal(sha256(members.get("lib/LeanBridge/Runtime/runtime.json")),pin.nativeRuntime);assert.equal(sha256(members.get("lib/LeanBridge/Runtime/binding.json")),pin.perlRuntime);}const meta=JSON.parse(members.get("META.json"));for(const phase of ["configure","runtime"])assert.equal(meta.prereqs[phase].requires["LeanBridge::Runtime"],p.role==="component"?"== "+runtime.version:undefined);roles[p.role]={manifest: m,files};
	}return {facts: {route,tree: pin.tree,model: pin.model,component: pin.component,configuration: pin.configuration,receipt: pin.receipt,binding: pin.binding,nativeRuntime: pin.nativeRuntime,perlRuntime: pin.perlRuntime},roles};
}
