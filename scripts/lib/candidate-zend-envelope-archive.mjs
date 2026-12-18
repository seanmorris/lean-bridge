/** @file Relate an archived public recursive field to the frozen Lean author and regenerate all three packages. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {envelopePins,checkEnvelope} from "./candidate-recursive-envelope.mjs";

const app="@lean-bridge-test/recursive-php-wasm",runtime="@lean-bridge/php-wasm-copied-runtime",api=app.slice(1);
const settings={npm: {name: app,version: "1.0.0"},composer: {name: api,version: "1.0.0"}};
const profile="php-wasm-copied-v1";
/**
 * Verify the recursive PHP-Wasm project and its author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param load - Load a helper from the immutable product checkout.
 */
async function checkProject(root,route,load)
{
	const {nativeRecursiveSource}=await load("tests/helpers/native-recursive-transport.mjs");
	const {nativeRecursiveReviewedIr}=await load("tests/helpers/native-recursive-reviewed.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const review=nativeRecursiveReviewedIr(),reviewed=route==="reviewed-ir";
	assert.equal(sha256(canonicalJson(review)),envelopePins.review);
	let source=await nativeRecursiveSource();
	for(const [original,wasm32] of [["value == 18446744073709551615","value == 4294967295"],["value == -9223372036854775808","value == -2147483648"]])
	{
		assert.equal(source.split(original).length,2);source=source.replace(original,wasm32);
	}
	const cfg=canonicalJson({
		schemaVersion: 1,modules: ["Recursive"]
		,...reviewed?{}:{exports: review.declarations.map(d=>d.source.declaration)}
		, targets: {"php-wasm": settings}});
	const files={
		"Recursive.lean": source
		, "lean-toolchain": "leanprover/lean4:v4.32.2\n"
		, "lakefile.toml": 'name = "recursive"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Recursive"\n'
		, "lean-bridge.exports.json": cfg,...reviewed?{"reviewed.binding-ir.json": canonicalJson(review)}:{}};
	assert.deepEqual((await readdir(root)).sort(),Object.keys(files).sort());
	for(const [n,b] of Object.entries(files))assert.equal(await readFile(join(root,n),"utf8"),b,n);
	const tree=(await inspectLeanProject(root)).sourceTreeSha256;
	return {tree,source: sha256(source),cfg,review: reviewed?envelopePins.review:null,files: Object.keys(files)};
}
/**
 * Extract the published component into an isolated directory.
 *
 * @param bytes - Original archive or receipt bytes.
 * @param dir - Working directory for the selected host.
 */
async function unpackCompiled(bytes,dir)
{
	await mkdir(dir);
	const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
	for(const [n,b] of files)if(n.startsWith("compiled/"))
	{
		const target=join(dir,n.slice("compiled/".length));
		await mkdir(dirname(target),{recursive: true});await writeFile(target,b,{flag: "wx"});
	}
	return files;
}
/**
 * Recreate the Envelope publication from the retained compiler output.
 *
 * @param base - Base path of the downstream installation.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param load - Load a helper from the immutable product checkout.
 * @param leanPrefix - Path to the producer's Lean installation.
 */
export async function reprojectEnvelope(base,route,load,leanPrefix)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route) && leanPrefix);
	const author=await checkProject(join(base,"project"),route,load),release=join(base,"release");
	const {receipt: r,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
	assert.equal(r.source.treeSha256,author.tree);assert.deepEqual(r.component,{id: "recursive@1.0.0",name: "recursive",version: "1.0.0"});
	const roles=Object.fromEntries(r.packages.map(p=>[p.role,p]));
	assert.deepEqual(Object.keys(roles).sort(),["api","component","runtime"]);assert.equal(r.packages.length,3);
	const dep=p=>({name: p.name,version: p.version,ecosystem: p.ecosystem});
	assert.deepEqual([roles.api.name,roles.component.name,roles.runtime.name],[api,app,runtime]);
	assert.deepEqual([roles.component.requires,roles.api.requires,roles.runtime.requires],[[dep(roles.runtime)],[dep(roles.component),dep(roles.runtime)],[]]);
	const files=["release/package-set-receipt.json","release/package-set-receipt.json.sha256","build.json",...author.files.map(n=>"project/"+n)];
	const bytes={},archives={};
	for(const [role,p] of Object.entries(roles))
	{
		assert.deepEqual([p.target,p.profile,p.artifacts.length],["php-wasm",profile,1]);
		const [a]=p.artifacts;bytes[role]=await readFile(join(release,a.path));archives[role]=sha256(bytes[role]);
		assert.deepEqual([archives[role],bytes[role].length],[a.sha256,a.bytes]);files.push("release/"+a.path);
	}
	const tmp=await mkdtemp(join(tmpdir(),"zend-envelope-projection-"));
	try
	{
		const componentRoot=join(tmp,"component"),runtimeRoot=join(tmp,"runtime"),outputRoot=join(tmp,"packages");
		const packed=await unpackCompiled(bytes.component,componentRoot),rt=await unpackCompiled(bytes.runtime,runtimeRoot);
		const model=JSON.parse(packed.get("compiled/model.json")),component=JSON.parse(packed.get("compiled/php-wasm-component.json"));
		const sites=checkEnvelope(model.bindingIr);
		assert.deepEqual(JSON.parse(packed.get("compiled/binding-ir.json")),model.bindingIr);
		assert.deepEqual([model.pointerBits,model.schemaVersion,model.profile,model.exports.length],[32,route==="reviewed-ir"?5:4,profile,18]);
		const ident=model.sourceIdentity;assert.deepEqual([ident.sourceTreeSha256,ident.exportConfigurationSource,ident.leanCommit],[author.tree,author.cfg,"f3b06c705e6c85f5314019d5d3baab0fec5b580c"]);
		assert.equal(ident.reviewedBindingIr?.sourceSha256??null,author.review);
		if(author.review)assert.equal(ident.reviewedBindingIr.source,await readFile(join(base,"project/reviewed.binding-ir.json"),"utf8"));
		assert.deepEqual(r.profiles,[{id: profile,bindingIrSha256: component.bindingIrSha256,runtimeIdentity: component.runtimeIdentity}]);
		for(const p of r.packages)assert.equal(p.runtimeIdentity,component.runtimeIdentity);
		assert.equal(sha256(packed.get("compiled/"+component.library)),component.wasmLibrary.sha256);
		const packing=JSON.parse(rt.get("runtime-identity.json")).packing;
		assert.equal(packing.nodeVersion,process.versions.node,"reprojection requires the producer's recorded Node version");
		const {buildPhpWasmCopiedPackages}=await load("src/release/php-wasm-copied-package.mjs");
		const {report}=await buildPhpWasmCopiedPackages({componentRoot,runtimeRoot,outputRoot,leanPrefix,npmSettings: settings.npm,composerSettings: settings.composer});
		assert.equal(report.runtimeIdentity,component.runtimeIdentity);
		for(const [role,p] of Object.entries(roles))
		{
			const a=report.archives.find(e=>e.name===p.name);
			assert.ok(a,role);assert.deepEqual(await readFile(join(outputRoot,"archives",a.archive)),bytes[role],role+" original archive");
		}
		const fact={candidate: corpusCandidate,route,sites,source: author.source,review: author.review,tree: author.tree,receipt: result.receiptSha256,archives};
		assert.deepEqual(JSON.parse(await readFile(join(base,"build.json"))),fact);
		return {files,fact,model: component.modelSha256,binding: component.bindingIrSha256,wasm: component.wasmLibrary.sha256,runtime: component.runtimeIdentity,loader: report.loaderIdentity,packing};
	}finally
	{await rm(tmp,{recursive: true,force: true});}
}
