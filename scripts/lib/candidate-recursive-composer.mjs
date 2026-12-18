/** @file Join the installed weak and strict recursive PHP consumers to their exact Composer package and public declarations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {phpProbeHeaderWitness} from "./candidate-php-recursive-header.mjs";
import {validateBrickMathInstall} from "../../tests/helpers/brick-math.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {phpIsolationFlags} from "../../tests/helpers/type-corpus-php.mjs";
import {phpRecursiveCallableDocumentation} from "../../tests/helpers/php-recursive-callable-docs.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";

export const recursiveComposerTitle="original recursive Composer archives preserve PHP callbacks and owned closures without producer tools";
export const composerProgram="tests/fixtures/structured-callable-consumers/php-recursive.php";
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],modes=["weak","strict"],hex=x=>assert.match(x,/^[a-f0-9]{64}$/u);
/**
 * Locate recursive fields in the public PHP declarations.
 *
 * @param ir - Public binding IR for this author route.
 * @param src - Public source for the generated application.
 */
export function recursiveComposerSites(ir,src)
{
	const contract=portableRecursiveContract(ir);
	for(const s of ["foreach(['alias','plain'] as $alias)","exported('call_nested_'.$alias)","check(equal($seen,$expected))","fn()=>$recursive($tree,80)","check(equal($recursive($tree,12),$tree))"])assert.ok(src.includes(s),s);
	assert.equal(src.split("strict_types=0").length,2);return {contract,raw: sha256(src),modes: Object.fromEntries(modes.map(k=>[k,sha256(src.replace("strict_types=0","strict_types="+(k==="strict"?1:0)))]))};
}
/**
 * Verify the recursive Composer observations and published members.
 *
 * @param r - Installation evidence for the selected release.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param sites - Public call sites exercised by the client.
 * @param docs - Generated declarations and documentation under review.
 */
export function recursiveComposerFacts(r,route,sites,docs)
{
	const e=r.php,o=r.observation,p=r.package,inner=e.packageReceipt,i=r.inspection;
	assert.deepEqual([r.path,r.reviewed,r.exports,r.signatures],[route==="ordinary-source"?"ordinary":"reviewed",route==="reviewed-ir",33,18]);
	for(const k of ["composerOnly","freshAuthor","sourceRemovedBeforeInstallation","handoffRemovedBeforeExecution","compilerFreeReassembly","deterministicReassembly"])assert.equal(r[k],true,k);
	for(const k of phpIsolationFlags)assert.equal(e[k],true,k);validateBrickMathInstall(e,e.deployment);
	assert.deepEqual([p.name,p.version,p.target,p.ecosystem,p.profile,p.role,p.runtimeDelivery,p.requires],["lean-bridge/structured","1.0.0","php-native","composer","native-library-v1","component","embedded",[]]);
	assert.deepEqual(p.artifacts.map(a=>a.path),["archives/lean-bridge-structured-1.0.0-linux-x86_64.zip"]);const archive=p.artifacts[0].sha256;
	assert.equal(e.archiveSha256,archive);assert.equal(e.packageReceiptSha256,hash(inner));assert.equal(r.probeSha256,sites.raw);
	assert.deepEqual(e.consumerSources,sites.modes);assert.deepEqual(e.executions.map(x=>x.mode),modes);assert.deepEqual(r.afterProbes,e.executions);
	assert.deepEqual([o.checks,o.rejections,o.seeds,o.actualPhpBits,o.compiledLean,o.installedPackage,o.publicApiOnly,o.primitiveChecks],[1130,389,6,64,true,true,true,0]);
	assert.deepEqual(o.shapes,["array","list","option","result","tuple","record","variant","alias","recursive"]);
	for(const {mode,observation} of e.executions)
	{assert.deepEqual(observation,o);assert.equal(e.deployment[mode+".php"].sha256,sites.modes[mode]);}
	assert.equal(e.requestSha256,hash({path: route,mixed: false}));assert.equal(e.deployment["request.json"].sha256,e.requestSha256);
	const prefix="vendor/"+p.name+"/";assert.deepEqual(Object.keys(e.deployment).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)).sort(),[...Object.keys(inner.files),"lean-bridge/package-receipt.json"].sort());
	for(const [k,v] of Object.entries(inner.files))assert.deepEqual(e.deployment[prefix+k],v);
	assert.equal(e.deployment[prefix+"lean-bridge/package-receipt.json"].sha256,e.packageReceiptSha256);
	for(const [lib,h] of Object.entries(o.nativeLibraries))
	{const member="native/linux-x64/"+lib;assert.equal(inner.files[member].sha256,h);}
	assert.equal(Object.keys(o.nativeLibraries).length,4);assert.equal(i.probes.originalArchiveSha256,archive);
	assert.equal(i.probes.originalPackagesUnchanged,true);assert.equal(i.tamper.originalPackagesUnchanged,true);assert.equal(i.tamper.cases.length,4);
	assert.ok(i.probes.host.faults>60000&&i.probes.native.faults>600);assert.deepEqual(r.documentation,{authorSha256: sha256(docs.author),configurationSha256: sha256(docs.configuration),consumerSha256: sha256(docs.example.source),standaloneLeanChecked: true,compiledVerbatim: true,stdout: docs.example.stdout,archiveSha256: archive});
	hex(e.hostSha256);hex(e.composerSha256);hex(e.declarationsSha256);assert.match(e.version,/^8\./u);assert.match(e.composerVersion,/^Composer version 2\./u);
	return {
		sites
		, manifest: e.packageReceiptSha256
		, request: e.requestSha256
		, host: e.hostSha256
		, composer: e.composerSha256
		, php: e.version
		, declarations: e.declarationsSha256
		, documentation: r.documentation
		, checks: o.checks
		, rejections: o.rejections
		, libraries: o.nativeLibraries
		, faults: [i.probes.host.faults,i.probes.native.faults]
		, tampered: i.tamper.cases.length};
}
/**
 * Check the Composer build against the original package inputs.
 *
 * @param folder - Working directory for the trial.
 * @param suite - Selected application or signature suite.
 * @param shared - Inputs shared by the suite's package builds.
 */
export async function checkRecursiveComposerBuild(folder,suite,shared)
{
	assert.equal(suite,"php-recursive-callables");checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),recursiveComposerTitle);
	const report=JSON.parse(await readFile(join(folder,"report.json")));assert.deepEqual([report.schemaVersion,report.mixed,report.reports.map(r=>r.path)],[1,false,["ordinary","reviewed"]]);
	const src=await readFile(composerProgram,"utf8"),docs=await phpRecursiveCallableDocumentation(),rows=[];
	for(const [index,r] of report.reports.entries())
	{
		const path=routes[index],dir=join(folder,path),handoff=join(dir,"handoff"),from=shared?join(shared,path,"handoff"):handoff;
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: from});
		assert.deepEqual(receipt.packages,[r.package]);assert.equal(result.receiptSha256,r.handoffSha256);
		const [archive]=r.package.artifacts,b=await readFile(join(from,archive.path)),files=readClosedPackageZip(b),loc="lean-bridge/package-receipt.json",inner=JSON.parse(files.get(loc));
		assert.deepEqual(inner,r.php.packageReceipt);assert.equal(files.get(loc).toString(),canonicalJson(inner));
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(inner.files),loc].sort());
		for(const [k,v] of Object.entries(inner.files))
		{const member=files.get(k);assert.deepEqual({bytes: member.length,sha256: sha256(member)},v);}
		const mb=await readFile(join(dir,"model.json")),model=JSON.parse(mb);assert.deepEqual(files.get("lean-bridge/component/model.json"),mb);
		assert.deepEqual(JSON.parse(files.get("lean-bridge/component/binding-ir.json")),r.bindingIr);assert.deepEqual(model.bindingIr,r.bindingIr);
		assert.equal(hashBindingIr(r.bindingIr),model.bindingIrSha256);assert.deepEqual(inner.sourceIdentity,model.sourceIdentity);
		const tree=receipt.source.treeSha256;assert.equal(tree,model.sourceIdentity.sourceTreeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),index===1);
		assert.deepEqual([inner.kind,inner.glibcMinimumVersion,inner.bindingIrSha256,inner.runtimeIdentity],["lean-bridge-ordinary-php-package","2.38",model.bindingIrSha256,r.package.runtimeIdentity]);
		assert.equal(sha256(files.get("lean-bridge/runtime.json")),inner.runtimeIdentity);
		assert.deepEqual(JSON.parse(files.get("lean-bridge/runtime.json")).files["include/lean_bridge_native_runtime.h"],phpProbeHeaderWitness.linux);
		const facts=recursiveComposerFacts(r,path,recursiveComposerSites(r.bindingIr,src),docs);
		rows.push({path,archive,tree,model: sha256(mb),receipt: result.receiptSha256,binding: inner.bindingIrSha256,runtime: inner.runtimeIdentity,facts});
	}
	return rows;
}
