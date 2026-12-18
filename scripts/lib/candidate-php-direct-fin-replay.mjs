/** @file Replay native PHP's exact Composer and C releases, offline feed, both strictness modes and relocations. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {brickMathSources} from "../../src/backends/php/brick-math.mjs";
import {brickMathRepository} from "../../tests/helpers/brick-math.mjs";
import {inspectFinContainerEdgePhpArchive} from "../../tests/helpers/fin-container-edge-php-closure.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {directFinContract,directFinRoutes} from "./candidate-direct-fin.mjs";
import {directFinPackage} from "./candidate-direct-fin-package.mjs";
import {replayDirectFinHostRoute} from "./candidate-direct-fin-host-replay.mjs";
import {phpFinTrees,phpFinSettings,phpFinSources,repairedPhpFinSources,phpFinOriginal,phpFinBoundary,phpDirectFinObserved,readPhpFinCaller,strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const hash=v=>sha256(canonicalJson(v)),id=b=>({bytes: Buffer.byteLength(b),sha256: sha256(b)}),hex=s=>assert.match(s,/^[0-9a-f]{64}$/u);
export const phpDirectVerifier="a6745b51a5c47f17e3d46badbf312a344acb04ca";
export const phpDirectSpec={
	groups: directFinRoutes
	, verifier: phpDirectVerifier
	, workflow: "candidate-php-direct-fin.yml"
	, tag: "ci/vo1224-php-direct-fin/"
	, title: "Install both direct Fin Composer releases in weak and strict PHP"
	, start: "clean native PHP build and installed Fin callers"
	, finish: "Verified native PHP Fin routes: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Install pinned Lean and PHP 8.3 CLI tools"
		, "Run two independent builds and both relocated PHP strictness modes"
		, ...directFinRoutes.map(r=>"Retain "+r+" Composer packages and both original installations")]
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["php-direct-fin-"+r+"-"+corpusCandidate+"-",256]]))
};
/**
 * Require the seven PHP declarations to document the correct parameter sites and result bounds.
 *
 * @param text - Public interface text from the installed package.
 */
export function directFinPhpApi(text)
{
	assert.ok(text.includes("namespace LeanNativeFin;"));const n="\\Brick\\Math\\BigInteger",actual={};
	for(const match of text.matchAll(/\/\*\*\n((?:(?! \*\/)[^\n]*\n)*) \*\/\nfunction (\w+)\(([^)]*)\): ([^ ]+) \{/gu))
	{
		const [,doc,name,params,result]=match;assert.ok(!Object.hasOwn(actual,name));const comments=doc.split("\n").filter(s=>s.startsWith(" * Checked Lean Fin bounds: "));
		assert.equal(comments.length,1);actual[name]={params,result,bounds: comments[0].slice(" * Checked Lean Fin bounds: ".length,-1)};
	}
	const expected=Object.fromEntries(Object.entries(directFinContract).map(([decl,ref])=>{
		const name=decl.split(".").at(-1).replace("succHuge","succ_huge"),args=ref.parameters.map((_,i)=>"$arg"+i);
		return [name,{params: args.map(a=>"mixed "+a).join(", "),result: name==="label"?"string":n,bounds: [...ref.parameters.flatMap((v,i)=>v?[args[i]+" < "+v.bound]:[]),...ref.result?["result < "+ref.result.bound]:[]].join("; ")}];
	}));assert.deepEqual(actual,expected);return hash(actual);
}
const bounds={"php-native": phpFinBoundary},original=blob=>readPhpFinCaller(blob(corpusCandidate,"tests/php-fin.test.mjs").toString()),boundary=blob=>blob(phpDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds.php");
/**
 * C additionally ships a GMP-facing API. Composer uses Brick Math and shares the other four native payloads.
 *
 * @param c - Recorded application or producer evidence.
 * @param php - PHP interpreter used by the consumer.
 */
export function comparePhpFinLibraries(c,php)
{
	const components=Object.keys(c).filter(k=>/^lib\/libcomponent_[a-f0-9]+\.so$/u.test(k));assert.equal(components.length,1);
	const common=[...components,"lib/libleanshared.so","lib/liblean_bridge_native.so","lib/libnative_fin.so"].sort();
	assert.deepEqual(Object.keys(c).sort(),[...common,"lib/libgmp.so.10","lib/libnative_fin_gmp.so"].sort());
	assert.deepEqual(Object.keys(php).sort(),common);for(const k of common)assert.deepEqual(php[k],c[k],k);
}
/**
 * Read the original PHP Fin inputs.
 *
 * @param group - Package group under review.
 * @param blob - Read a pinned file from the producer revision.
 */
function inputs(group,blob)
{
	assert.equal(sha256(original(blob)),phpFinOriginal);assert.equal(sha256(boundary(blob)),phpFinBoundary);
	const src="src/backends/php/brick-math.source.json";assert.deepEqual(blob(corpusCandidate,src),blob(phpDirectVerifier,src));
	assert.match(group.tools.version,/^8\.3\./u);assert.match(group.tools.composerVersion,/^Composer version 2\./u);hex(group.tools.php);hex(group.tools.composer);
}
/**
 * Verify the PHP Fin archives against the author inputs.
 *
 * @param options - PHP Fin receipt and original binding inputs.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.receipt - Authenticated package receipt.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.release - Release identity from the producer.
 * @param options.blob - Read a pinned file from the producer revision.
 * @param options.group - Package group under review.
 */
async function open({handoff,receipt,modelBytes,release,blob,group})
{
	const model=JSON.parse(modelBytes);
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["c","php-native"]);const c=receipt.packages.find(p=>p.target==="c"),php=receipt.packages.find(p=>p.target==="php-native");
	for(const [p,ecosystem] of [[c,"c"],[php,"composer"]])assert.deepEqual([p.ecosystem,p.role,p.profile,p.runtimeDelivery,p.requires,p.artifacts.length,p.name,p.version],[ecosystem,"component","native-library-v1","embedded",[],1,phpFinSettings[p.target].name,"1.0.0"]);
	const cp=directFinPackage("c",await readFile(join(handoff,c.artifacts[0].path)),c,modelBytes),[a]=php.artifacts,bytes=await readFile(join(handoff,a.path));
	assert.equal(a.path,"archives/lean-bridge-fixtures-native-fin-1.0.0-linux-x86_64.zip");assert.deepEqual(id(bytes),{bytes: a.bytes,sha256: a.sha256});
	const {members,receipt: m,receiptBytes,packageFileSetSha256}=inspectFinContainerEdgePhpArchive(bytes,a.sha256);
	assert.deepEqual([m.namespace,m.bindingIrSha256,m.glibcMinimumVersion,m.name,m.version,m.runtimeIdentity,m.sourceIdentity,m.component],["LeanNativeFin",release.binding,"2.38",php.name,php.version,cp.runtime,model.sourceIdentity,model.component]);
	assert.equal(m.runtimeIdentity,php.runtimeIdentity);assert.deepEqual(members.get("lean-bridge/component/model.json"),modelBytes);assert.deepEqual(JSON.parse(members.get("lean-bridge/component/binding-ir.json")),model.bindingIr);
	assert.equal(sha256(members.get("lean-bridge/runtime.json")),cp.runtime);
	const libraries=Object.fromEntries(Object.entries(m.files).filter(([k])=>k.startsWith("native/linux-x64/")).map(([k,v])=>["lib/"+basename(k),v]));
	comparePhpFinLibraries(cp.libraries,libraries);
	const apiBytes=members.get("src/Api.php"),api=directFinPhpApi(apiBytes.toString());
	const files=Object.fromEntries(Object.entries(brickMathSources()).map(([p,b])=>[p,id(b)]));
	const dir=await mkdtemp(join(tmpdir(),"lb-fin-brick-"));let feed;
	try
	{await brickMathRepository(dir);feed=id(await readFile(join(dir,"brick-math-1.0.0.zip")));}finally
	{await rm(dir,{recursive: true});}
	const feedFiles={...Object.fromEntries(Object.entries(files).map(([p,v])=>["brick-math/"+p,v])),"brick-math-1.0.0.zip": feed,"component.zip": id(bytes)};
	return {packages: {c: cp
		, php: {
			archive: a.sha256
			, manifest: sha256(receiptBytes)
			, fileSet: packageFileSetSha256
			, runtime: m.runtimeIdentity
			, libraries
			, source: sha256(apiBytes)
			, api
			, dependency: hash(files)
			, dependencyZip: feed
			, feed: hash(feedFiles)
			, strict: [sha256(strictFinPhp(original(blob))),sha256(strictFinPhp(boundary(blob)))]
			, php: group.tools.php
			, composer: group.tools.composer}}};
}
/**
 * Check the installed PHP Fin trial against the original release.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param packages - Packages supplied to the installed application.
 */
export function phpDirectFinTrial(t,route,pass,release,packages)
{
	assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,release,["php-native"]]);
	const client=t.clients["php-native"],p=packages.php;assert.equal(client.archive,p.archive);
	for(const [i,o] of client.observations.entries())
	{
		assert.equal(o.strict,p.strict[i]);assert.equal(o.closure.dependencyFilesSha256,p.dependency);assert.equal(hash(o.feed),p.feed);
		assert.deepEqual([o.closure.receiptSha256,o.closure.packageFileSetSha256,o.closure.toolsSha256],[p.manifest,p.fileSet,hash(o.tools)]);
		for(const h of [p.php,p.composer])assert.equal(Object.values(o.tools).filter(v=>v.sha256===h).length,1);
		hex(o.closure.vendorFilesSha256);hex(o.closure.generatedFilesSha256);
	}
	const observed=phpDirectFinObserved("php-native",client);return {original: hash(t),semantic: hash({release,observations: {"php-native": observed}})};
}
/**
 * Replay the installed PHP Fin author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param blob - Read a pinned file from the producer revision.
 * @param repair - Select the repaired product instead of the original control.
 */
export function replayPhpDirectRoute(root,route,origin,blob,repair=null)
{
	return replayDirectFinHostRoute(root,route,origin,blob,{
		verifier: repair?.verifier??phpDirectVerifier
		, sources: repair?repairedPhpFinSources:phpFinSources
		, trees: phpFinTrees
		, settings: phpFinSettings
		, bounds
		, /**
		 * Check the original PHP inputs and compare repaired sources with their controls.
		 *
		 * @param g - Trial group under review.
		 * @param b - Read a file at a specific revision.
		 */
		inputs(g,b){
			inputs(g,b);
			if(repair)
			{
				assert.deepEqual(b(workshopPackageProduct,"tests/php-fin.test.mjs"),b(corpusCandidate,"tests/php-fin.test.mjs"));
				assert.deepEqual(b(repair.verifier,"tests/fixtures/candidate-direct-fin/bounds.php"),boundary(b));
				assert.deepEqual(b(workshopPackageProduct,"src/backends/php/brick-math.source.json"),b(corpusCandidate,"src/backends/php/brick-math.source.json"));
			}
		}
		, open
		, trial: (t,r,p,release,facts)=>phpDirectFinTrial(t,r,p,release,facts.packages),
		...repair?{product: workshopPackageProduct
			, checkCapture: (c,{route,pass,release,receipt,model,config})=>{
				assert.deepEqual(c,{product: workshopPackageProduct,route,pass,tree: release.sourceTree,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: ["c","php-native"],config: hash(config),binding: release.binding,model: release.model,review: model.sourceIdentity.reviewedBindingIr?.sourceSha256??null,runtime: receipt.profiles[0].runtimeIdentity,receipt: release.receipt,archives: release.archives});
				for(const h of [c.author,c.output])
				{hex(h);assert.ok(!repair.roots.has(h));repair.roots.add(h);}
			}
		}:{}
	});
}
