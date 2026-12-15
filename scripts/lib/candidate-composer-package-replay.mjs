/** @file Inspect the Composer ZIP and the files each relocated consumer could actually autoload. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {phpHash} from "./candidate-composer-signatures.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";

const host="php-native",id=b=>({bytes: Buffer.byteLength(b),sha256: sha256(b)}),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Load the original Composer dependency used by the client.
 *
 * @param load - Load a helper from the immutable product checkout.
 */
export async function composerDependency(load)
{
	const {brickMathSources}=await load("src/backends/php/brick-math.mjs"),{brickMathRepository}=await load("tests/helpers/brick-math.mjs");
	const dir=await mkdtemp(join(tmpdir(),"lb-composer-feed-check-"));
	try
	{
		await brickMathRepository(dir);const archive=id(await readFile(join(dir,"brick-math-1.0.0.zip"))),files=Object.fromEntries(Object.entries(brickMathSources()).map(([p,b])=>[p,id(b)]));
		return {archive,files};
	}finally
	{await rm(dir,{recursive: true});}
}
/**
 * Reconstruct a Composer release from its exact package set.
 *
 * @param root - Root directory for this isolated replay.
 * @param settings - Target configuration for the selected suite.
 * @param modelBytes - Original serialized binding model.
 * @param load - Load a helper from the immutable product checkout.
 * @param dependency - Required downstream dependency for the application.
 * @param apiNamespace - Public PHP namespace generated for this application.
 */
export async function replayComposerPackage(root,settings,modelBytes,load,dependency,apiNamespace)
{
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const file="package-set-receipt.json",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,file)});
	const model=JSON.parse(modelBytes),tree=model.sourceIdentity.sourceTreeSha256;assert.equal(receipt.source.treeSha256,tree);assert.equal(receipt.packages.length,1);
	const [p]=receipt.packages;assert.equal(p.artifacts.length,1);await checkFinHandoffTree(root,[file,file+".sha256",p.artifacts[0].path]);
	return inspectComposerPackageEntry(root,p,result.receiptSha256,settings,modelBytes,load,dependency,apiNamespace);
}
/**
 * The caller verifies the complete enclosing package set before selecting its Composer component.
 *
 * @param root - Root directory for this isolated replay.
 * @param p - Selected Composer package entry.
 * @param receiptSha256 - Required SHA-256 of the package receipt.
 * @param settings - Target configuration for the selected suite.
 * @param modelBytes - Original serialized binding model.
 * @param load - Load a helper from the immutable product checkout.
 * @param dependency - Required downstream dependency for the application.
 * @param apiNamespace - Public PHP namespace generated for this application.
 */
export async function inspectComposerPackageEntry(root,p,receiptSha256,settings,modelBytes,load,dependency,apiNamespace)
{
	const {inspectFinContainerEdgePhpArchive}=await load("tests/helpers/fin-container-edge-php-closure.mjs");
	const model=JSON.parse(modelBytes),tree=model.sourceIdentity.sourceTreeSha256;
	assert.deepEqual([p.target,p.ecosystem,p.role,p.profile,p.runtimeDelivery,p.requires,p.name,p.version],[host,"composer","component","native-library-v1","embedded",[],settings.name,settings.version]);
	assert.equal(p.artifacts.length,1);const [a]=p.artifacts;assert.equal(a.path,"archives/"+p.name.replace("/","-")+"-"+p.version+"-linux-x86_64.zip");
	const bytes=await readFile(join(root,a.path));assert.equal(bytes.length,a.bytes);
	const {members,receipt: m,receiptBytes,packageFileSetSha256}=inspectFinContainerEdgePhpArchive(bytes,a.sha256);
	assert.deepEqual([m.name,m.version,m.glibcMinimumVersion,m.namespace,m.component,m.bindingIrSha256,m.runtimeIdentity,m.sourceIdentity],[p.name,p.version,"2.38",apiNamespace,model.component,model.bindingIrSha256,p.runtimeIdentity,model.sourceIdentity]);
	assert.deepEqual(members.get("lean-bridge/component/model.json"),modelBytes);assert.deepEqual(JSON.parse(members.get("lean-bridge/component/binding-ir.json")),model.bindingIr);
	assert.equal(sha256(members.get("lean-bridge/runtime.json")),p.runtimeIdentity);const api=members.get("src/Api.php");assert.ok(api.toString().includes("namespace "+apiNamespace+";"));
	const libs=Object.fromEntries([...members].filter(([k])=>k.startsWith("native/linux-x64/")).map(([k,b])=>{assert.equal(b.readUInt32BE(0),0x7f454c46,k);return [k,id(b)];}));
	for(const k of ["libleanshared.so","liblean_bridge_native.so"])assert.ok(libs["native/linux-x64/"+k],k);
	const feed={"component.zip": id(bytes),"brick-math-1.0.0.zip": dependency.archive,...Object.fromEntries(Object.entries(dependency.files).map(([p,v])=>["brick-math/"+p,v]))};
	const compiler=Object.fromEntries(["artifacts.json","binding-ir.json","generated.lean","metadata.json","model.json","native-component.json"].map(f=>[f,sha256(members.get("lean-bridge/component/"+f))]));
	return {
		receipt: receiptSha256
		, artifact: a
		, model: sha256(modelBytes)
		, binding: model.bindingIrSha256
		, tree
		, runtime: p.runtimeIdentity
		, compiler
		, manifest: sha256(receiptBytes)
		, fileSet: packageFileSetSha256
		, api: sha256(api)
		, libs
		, dependency: phpHash(dependency.files)
		, dependencyZip: dependency.archive
		, feed: phpHash(feed)};
}
/**
 * Check the isolated Composer application installations.
 *
 * @param client - Downstream application under test.
 * @param p - Selected Composer package entry.
 * @param tools - Recorded toolchain and executable identities.
 */
export function checkComposerInstallations(client,p,tools)
{
	assert.equal(client.archive,p.artifact.sha256);assert.match(tools.version,/^8\.3\./u);assert.match(tools.composerVersion,/^Composer version 2\./u);
	for(const o of client.observations)
	{
		const c=o.closure;assert.deepEqual([c.receiptSha256,c.packageFileSetSha256,c.dependencyFilesSha256,phpHash(o.feed)],[p.manifest,p.fileSet,p.dependency,p.feed]);
		assert.equal(c.toolsSha256,phpHash(o.tools));for(const t of [tools.php,tools.composer])
		{hex(t);assert.equal(Object.values(o.tools).filter(v=>v.sha256===t).length,1);}
		hex(c.generatedFilesSha256);hex(c.vendorFilesSha256);
	}
}
