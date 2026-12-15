/** @file Reconstruct the shipped adapters from the compiled layout, not the review document's declaration order. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compileOwnedAggregateModel} from "../../src/abi/owned-aggregate-model.mjs";
import {reconcileReviewedOwnedSource} from "../../src/analyze/reviewed-owned-source.mjs";
import {compiledPackageMetadata} from "../../src/analyze/package-metadata.mjs";
import {generateOwnedPythonPackage} from "../../src/backends/python/owned-package.mjs";
import {generateOwnedRubyPackage} from "../../src/backends/ruby/owned-package.mjs";
import {generateOwnedRustPackage} from "../../src/backends/rust/owned-package.mjs";
import {copiedRustLock} from "../../src/backends/rust/copied-values.mjs";
import {openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {fieldTargets,portableOwnedFieldSites,ownedFieldDigest as hash} from "./candidate-portable-owned-fields.mjs";

/**
 * Match the owned (schema 4) compiler's identity, including validation of ownership and refinements.
 *
 * @param ir - Public binding IR for this author route.
 * @param model - Binding model emitted for this route.
 * @param component - Published component package.
 * @param embedded - Package metadata embedded in the release.
 */
export function verifyOwnedFieldBinding(ir,model,component,embedded)
{
	const {bindingIrSha256: binding}=compileOwnedAggregateModel(ir);
	assert.deepEqual([model.bindingIrSha256,component.bindingIrSha256,embedded.bindingIrSha256],[binding,binding,binding]);
	return binding;
}

/**
 * Validate the host's actual import directory as well as its embedded native loader inputs.
 *
 * @param members - Files extracted from the archive.
 * @param host - Downstream language or runtime profile.
 * @param generated - Expected generated application sources.
 * @param libraries - Native libraries required by the package.
 */
export function verifyOwnedFieldPayload(members,host,generated,libraries)
{
	assert.ok(Object.hasOwn(fieldTargets,host));const module="lean_owned_checked_records",python=host==="python";
	if(python)assert.equal(generated.packageDir,module);
	const verify=(path,digest)=>{assert.ok(members.has(path),path);assert.equal(sha256(members.get(path)),digest,path);};
	for(const [p,content] of Object.entries(generated.files))
	{
		const path=python&&!p.startsWith(module+"/")?module+"/lean_bridge/"+p:p;
		verify(path,sha256(content));
	}
	const native=(python?module+"/":host==="ruby"?"lib/"+generated.requirePath+"/":"")+"native/linux-x64/";
	for(const [lib,digest] of Object.entries(libraries))verify(native+lib,digest);
}

/**
 * Inspect the selected archive against its producer and review records.
 *
 * @param dir - Working directory for the selected host.
 * @param pkg - Package record from the release receipt.
 * @param host - Downstream language or runtime profile.
 * @param selected - Public package selected by the downstream client.
 * @param authority - Independent producer and upload records.
 * @param row - Recorded observations for one author route.
 * @param reviewAuthority - Original independently reviewed binding identity.
 */
export async function inspectOwnedFieldArchive(dir,pkg,host,selected,authority,row,reviewAuthority)
{
	const target=fieldTargets[host],{name,version}=selected.configuration.targets[target],module="lean_owned_checked_records";
	assert.equal(pkg.target,target);
	const {members,base,embedded,inner,lock}=await openPortableRelease(dir,pkg,name,module,"lean-bridge-owned-python-package");
	const get=p=>{const b=members.get(p);assert.ok(b,p);return b;},json=p=>JSON.parse(get(base+p));
	const model=json("component/model.json"),ir=model.bindingIr,component=json("component/native-component.json");
	assert.deepEqual(component,row.componentReceipts[host]);assert.equal(component.modelSha256,sha256(get(base+"component/model.json")));
	assert.deepEqual(json("component/binding-ir.json"),ir);
	const review=reviewAuthority.reviewedBindingIr;
	assert.deepEqual([review.path,review.source,review.sourceSha256],["api.binding-ir.json",canonicalJson(selected.reviewedIr),authority.review]);
	// Check both compilations against the real reviewed request; the ordinary build itself must not claim reviewed provenance.
	reconcileReviewedOwnedSource(review,ir,reviewAuthority);
	assert.deepEqual(portableOwnedFieldSites(ir,!selected.resultOnly),authority.sites);
	const binding=verifyOwnedFieldBinding(ir,model,component,embedded),si=model.sourceIdentity;
	assert.deepEqual([embedded.sourceIdentity,component.sourceIdentity],[si,si]);
	assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSource,si.exportConfigurationSha256],[authority.tree,canonicalJson(selected.configuration),hash(selected.configuration)]);
	if(selected.authorRoute==="reviewed")
	{
		const r=si.reviewedBindingIr;assert.deepEqual([r.path,r.source,r.sourceSha256],["api.binding-ir.json",canonicalJson(selected.reviewedIr),authority.review]);
	}else assert.equal(si.reviewedBindingIr,undefined);
	const runtime=json("runtime.json"),runtimeIdentity=sha256(get(base+"runtime.json"));
	assert.deepEqual([component.runtimeIdentity,embedded.runtimeIdentity,pkg.runtimeIdentity],[runtimeIdentity,runtimeIdentity,runtimeIdentity]);
	const ruby=host==="ruby",python=host==="python",adapter=json(ruby?"native-ruby-adapter.json":"native-c-adapter.json");
	const gmp=ruby?"libgmp-lean-bridge.so.10":"libgmp.so.10";
	const libraries={
		[adapter.library]: adapter.files["lib/"+adapter.library].sha256
		, [component.library]: component.nativeLibrary.sha256
		, [gmp]: adapter.files["gmp/lib/"+gmp].sha256,...Object.fromEntries(Object.entries(runtime.files).filter(([p])=>p.startsWith("lib/")).map(([p,f])=>[p.slice(4),f.sha256])) };
	const graph=model.ownedGraph,options={
		transferredInputs: Boolean(graph.inputTransfers)
		, anchoredResults: Boolean(graph.resultAnchors)
		, receiverExports: Boolean(graph.receiverExports)
		, hostCallbacks: Boolean(graph.hostCallbacks)
		, callbackResultAnchors: Boolean(graph.callbackResultAnchors)};
	const generate=e=>python?generateOwnedPythonPackage(ir,e,options):ruby?generateOwnedRubyPackage(ir,e,options)
		:generateOwnedRustPackage(ir,e,{name,version,metadata: compiledPackageMetadata(si)},options);
	const contract=generate(null).contract;
	assert.deepEqual(embedded.ownedValues,contract);
	const generated=generate({runtimeIdentity,componentId: model.component.id,componentReceiptSha256: hash(component),ownedValues: contract,library: adapter.library,libraries});
	verifyOwnedFieldPayload(members,host,generated,libraries);
	if(host==="rust")
	{
		assert.equal(lock.toString(),await copiedRustLock(name,version));assert.equal(sha256(lock),row.dependencies.lockSha256);
		assert.equal(row.dependencies.archive,"rust-dependencies.tar.gz");assert.ok(row.dependencies.packages.length>0);
	}
	return {
		archive: pkg.artifacts[0].sha256
		, inner
		, files: hash(embedded.files)
		, model: component.modelSha256
		, binding
		, runtime: runtimeIdentity
		, sourceTree: si.sourceTreeSha256
		, contract: hash(contract)
		, publicFiles: hash(generated.files)
		, libraries: hash(libraries),...(lock?{lock: sha256(lock)}:{})};
}
