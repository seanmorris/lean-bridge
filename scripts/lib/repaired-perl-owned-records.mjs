/** @file Bind original Perl callers, separately reviewed author inputs, and real cache-disabled compiler calls. */
import assert from "node:assert/strict";
import {link,readFile,realpath,unlink} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {ownedCheckedRecordNativeSelection,ownedCheckedRecordNativeRoutes as routes} from "../../tests/helpers/owned-checked-record-native-fixture.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativePerlCallerHash} from "./candidate-owned-native-perl-sites.mjs";
import {perlAbis} from "./native-perl-candidate.mjs";
import {inspectOwnedSites} from "./candidate-owned-native-perl-sites.mjs";
import {ownedCheckedRecordHostedLanes} from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {replayOwnedCheckedRecordHostedOutput} from "../../tests/helpers/owned-checked-record-hosted-output.mjs";
import {archiveDigest} from "./candidate-oracle-handoff.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlOwnerTest="tests/owned-checked-record-perl-packaging.test.mjs";
/**
 * Read the original Perl ownership reference.
 */
export async function perlOwnerReference()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/owned-perl-pair-first-sites.json",import.meta.url));
	assert.equal(sha256(raw),"f5e5817f8118fdffbc30200038a5044b313fc8eac07c71a8e7c2760e8f3bc0e7");
	const r=JSON.parse(raw);assert.deepEqual(r.sites.rows.map(x=>x.route),routes);return r;
}
const fixtureFor=route=>ownedCheckedRecordNativeSelection(route,["cpan"]);
/**
 * Capture an uncached Perl ownership build.
 *
 * @param b - Completed build returned by the compiler.
 * @param options - Build options for the selected project.
 * @param actual - Options passed to the compiler with caching disabled.
 */
export async function collectPerlOwnerBuild(b,options,actual)
{
	const cache={policy: "off",directory: null};assert.deepEqual(actual,{...options,cache});
	const project=await realpath(actual.projectRoot),output=await realpath(actual.outputRoot);
	assert.deepEqual([b.project,b.output,b.targets,actual.targets,b.profile,b.backend,b.ecosystem],
		[project,output,["cpan"],["cpan"],"native-library-v1","perl","cpan"]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
	const raw=await readFile(join(output,"native/component/model.json")),m=JSON.parse(raw),tree=m.sourceIdentity.sourceTreeSha256;
	const ref=(await perlOwnerReference()).sites.rows.find(x=>x.tree===tree);assert.ok(ref,"unexpected Perl author tree");
	const {route}=ref,{configuration,reviewedIr,authorRoute}=fixtureFor(route),cfg=await readFile(join(project,"lean-bridge.exports.json"));
	assert.equal(cfg.toString(),canonicalJson(configuration));const reviewed=authorRoute==="reviewed";
	if(reviewed)
	{
		const ir=await readFile(join(project,"api.binding-ir.json"),"utf8");assert.equal(ir,canonicalJson(reviewedIr));
		assert.equal(m.sourceIdentity.reviewedBindingIr.path,"api.binding-ir.json");assert.equal(m.sourceIdentity.reviewedBindingIr.source,ir);
		assert.equal(m.sourceIdentity.reviewedBindingIr.semanticSha256,b.reviewedBindingIrSha256);
	}else assert.equal(m.sourceIdentity.reviewedBindingIr??null,null);
	assert.deepEqual(receipt.source,{treeSha256: tree});
	assert.deepEqual(receipt.profiles,[{id: b.profile,bindingIrSha256: m.bindingIrSha256,runtimeIdentity: b.nativeRuntimeIdentity}]);
	assert.equal(b.bindingIrSha256,ref.binding);assert.equal(sha256(raw),ref.model);
	assert.equal(b.packages.length,2);const packs={};
	for(const p of receipt.packages)
	{
		assert.equal(p.artifacts.length,1);const [a]=p.artifacts,items=b.packages.filter(k=>k.archive===basename(a.path));assert.equal(items.length,1);
		const [k]=items;assert.deepEqual([k.ecosystem,k.backend,k.compilerAccess,k.runtimeIdentity,k.sha256],["cpan","perl",false,b.runtimeIdentity,a.sha256]);
		assert.equal(k.abiVariants.length,4);assert.equal(new Set(k.abiVariants).size,4);packs[p.role]={archive: a,abis: [...k.abiVariants].sort()};
	}
	assert.deepEqual(Object.keys(packs).sort(),["component","runtime"]);assert.deepEqual(packs.component.abis,packs.runtime.abis);
	return {
		route
		, tree
		, model: sha256(raw)
		, binding: b.bindingIrSha256
		, native: b.nativeRuntimeIdentity
		, cpan: b.runtimeIdentity
		, receipt: result.receiptSha256
		, packs
		, cache
		, author: sha256(project)
		, output: sha256(output)
		, config: sha256(cfg)
		, review: reviewed?hash(reviewedIr):null};
}
/**
 * Load the Perl ownership inputs from retained files.
 *
 * @param read - Read a retained input by name.
 */
export function perlOwnerInputs(read)
{
	const helpers=["copied-fixture-install","owned-checked-record-fixture","owned-checked-record-native-fixture","owned-checked-record-mixed-fixture","owned-perl-installed-assets","package-set","perl-graph-probes"];
	const paths=[
		perlOwnerTest
		, ".github/workflows/owned-checked-record-native-perl.yml"
		, ...helpers.map(n=>"tests/helpers/"+n+".mjs")
		, ...["installed","result-only"].map(n=>"tests/fixtures/structured-types/owned-checked-record-"+n+".pl")];
	const inputs=Object.fromEntries(paths.map(p=>[p,sha256(read(p))]));
	// The shared installer changed its native C-family branch; keep every other input identical to the historical gate.
	const shared="tests/helpers/copied-fixture-install.mjs";
	assert.equal(inputs[shared],"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707");
	assert.equal(hash({...inputs,[shared]: "d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5"}),"e45753486f860225fac3dc7be2601b1ac5c906aa8010294990de436b82c79189");return inputs;
}
/**
 * The four original receipts all name the same runtime tarball. Transfer it once; restore only validated paths.
 *
 * @param packaging - Root of the Perl packaging evidence.
 * @param restore - Restore shared runtime links instead of removing duplicate copies.
 */
export async function sharePerlOwnerRuntime(packaging,restore)
{
	let first;for(const route of routes)
	{
		const dir=join(packaging,"evidence",route,"handoff"),r=JSON.parse(await readFile(join(dir,"package-set-receipt.json")));
		const rt=r.packages.filter(p=>p.role==="runtime");assert.equal(rt.length,1);assert.equal(rt[0].artifacts.length,1);
		const [a]=rt[0].artifacts;assert.match(a.path,/^archives\/LeanBridge-Runtime-[0-9.]+\.tar\.gz$/u);const path=join(dir,a.path);
		if(!first)
		{assert.equal(await archiveDigest(path),a.sha256);first={a,path};continue;}
		assert.deepEqual(a,first.a);
		if(restore)await link(first.path,path);
		assert.equal(await archiveDigest(path),a.sha256);if(!restore)await unlink(path);
	}
}
/**
 * Examine a Perl ownership trial against the original inputs.
 *
 * @param original - Original input or control for this comparison.
 * @param captures - Build captures from the isolated compiler runs.
 * @param read - Read a retained input by name.
 */
export async function inspectPerlOwnerTrial(original,captures,read)
{
	const producer=await replayOwnedCheckedRecordHostedOutput("perl",original,workshopPackageProduct,read);
	assert.equal(producer.tests,6);const dir=join(original,ownedCheckedRecordHostedLanes.perl.packaging);
	const sites=await inspectOwnedSites("perl",dir,workshopPackageProduct,producer.reportSha256,producer.routes,read);
	const reference=await perlOwnerReference(),roots=new Set();assert.deepEqual(captures.map(c=>c.route),routes);
	for(const [i,row] of sites.rows.entries())
	{
		const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,producer.routes[i].path,"package-set-receipt.json")});
		const archives=receipt.packages.flatMap(p=>p.artifacts).sort((a,b)=>a.path.localeCompare(b.path));
		checkPerlOwnerBuild(captures[i],row,reference.sites.rows[i],archives,roots);
	}assert.equal(roots.size,8);return {producer,sites};
}
/**
 * Verify a Perl ownership build and its archives.
 *
 * @param c - Recorded application or producer evidence.
 * @param row - Recorded observations for one author route.
 * @param ref - Reference evidence for the original release.
 * @param archives - Release archives indexed by name.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkPerlOwnerBuild(c,row,ref,archives,roots)
{
	const {route}=row,full=route.endsWith("-full"),f=fixtureFor(route);
	assert.equal(ref.route,route);for(const k of ["source","tree","model","binding","contract","sites"])assert.deepEqual(row[k],ref[k],k);
	assert.deepEqual([row.clients.perl.caller,row.clients.perl.matrix,row.clients.perl.api,row.clients.perl.perl],
		[nativePerlCallerHash("perl",full),ref.clients.perl.matrix,ref.clients.perl.api,ref.clients.perl.perl]);
	assert.deepEqual([c.route,c.tree,c.model,c.binding,c.native,c.receipt,c.cache,c.config,c.review],
		[route,row.tree,row.model,row.binding,row.runtime,row.receipt,{policy: "off",directory: null},hash(f.configuration),f.authorRoute==="reviewed"?hash(f.reviewedIr):null]);
	assert.match(c.cpan,/^[a-f0-9]{64}$/u);assert.deepEqual(Object.keys(c.packs).sort(),["component","runtime"]);
	assert.deepEqual([c.packs.component.archive,c.packs.runtime.archive],archives);assert.equal(row.clients.perl.archive,c.packs.component.archive.sha256);
	const images=row.clients.perl.xs.images;assert.deepEqual(Object.keys(images).sort(),[...perlAbis].sort());
	const abis=Object.values(images).map(v=>v.abi).sort();for(const k of ["component","runtime"])assert.deepEqual(c.packs[k].abis,abis);
	for(const h of [c.author,c.output])
	{assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(h),"reused Perl author or output directory");roots.add(h);}
}
