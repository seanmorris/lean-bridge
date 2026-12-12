/** @file Recover both recursive authors and verify the exact Python, Ruby and Rust installations. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeRecursiveCallableReviewedIr,nativeRecursiveCallableArities,nativeRecursiveCallableExports} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {checkFinVendor,openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {corpusCandidate as frozenProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
import {portableRecursiveContract,checkPortableRecursiveResult,recursiveBoundary,recursivePortableHosts,recursivePortableReview,recursivePortableSources,recursivePortableTrees} from "./candidate-portable-recursive.mjs";

export const portableRecursiveVerifier="2fdc84329aa2bad0099e1c2615cbd62b9e151e7d";
export const repairedRecursiveVerifier="5a930226b2923992c2c6fc429df26336412ac79b";
const hosts=Object.keys(recursivePortableHosts),hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const fixture="tests/fixtures/onboarding/structured-callables/",consumers="tests/fixtures/structured-callable-consumers/";
/**
 * Check not just the hosted exit status but what each original program saw on each side of relocation.
 *
 * @param host - Installed package consumer.
 * @param trace - Original client output and identified package.
 * @param facts - Source identities and artifact bytes independently recovered during replay.
 */
export function checkRecursiveTrace(host,trace,facts)
{
	assert.ok(hosts.includes(host));assert.deepEqual([trace.archive,trace.bounds,trace.source],[facts.archive,facts.bounds,facts.source]);
	assert.deepEqual(trace.support??{},facts.support);assert.deepEqual(trace.observations.map(o=>o.relocated),[false,true]);
	assert.deepEqual(trace.observations[0].outputs,trace.observations[1].outputs);
	for(const {outputs} of trace.observations)
	{assert.equal(outputs.length,2);checkPortableRecursiveResult(host,outputs[0]);assert.equal(outputs[1],recursiveBoundary);}
	if(host==="rust")
	{assert.equal(trace.sourceRemoved,true);assert.equal(trace.registry,facts.vendor.archive);digest(trace.lock);digest(trace.executables.consumer);digest(trace.executables.bounds);assert.notEqual(trace.executables.consumer,trace.executables.bounds);}
	else digest(trace.interpreter);
}
/**
 * Bind the original archives, ordinary and reviewed modules, public clients, and offline dependency closures.
 *
 * @param selection - Extracted original ZIP, author route, pinned blob reader and authenticated first-attempt log.
 */
export async function replayPortableRecursiveSelection(selection)
{
	const {root,route,events,blob}=selection,raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(c));
	const repair=selection.repair===true,corpusCandidate=repair?workshopPackageProduct:frozenProduct,verifier=repair?repairedRecursiveVerifier:portableRecursiveVerifier;
	const once=s=>assert.equal(events.filter(e=>e===s).length,1,s);once(route+" portable recursive comparison "+sha256(raw));
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.route,c.sourceSet,c.reviewSha],[1,corpusCandidate,verifier,route,recursivePortableSources,recursivePortableReview]);
	const sources={},get=(sha,p)=>{const b=blob(sha,p);sources[p]=sha256(b);return b;};
	const review=nativeRecursiveCallableReviewedIr(),targets=Object.fromEntries(Object.values(recursivePortableHosts).map(([,t])=>[t,{name: "structured-api",version: "1.0.0"}]));
	const config={schemaVersion: 1,modules: ["Structured"],targets,...route==="ordinary"?{exports: nativeRecursiveCallableExports,arities: nativeRecursiveCallableArities}:{}};
	assert.equal(hash(review),recursivePortableReview);const scratch=await mkdtemp(join(tmpdir(),"recursive-author-replay-"));let tree,lean;
	try
	{
		const dir=join(scratch,"author");await mkdir(dir);const base=get(corpusCandidate,fixture+"Structured.lean").toString().split("end Structured");assert.equal(base.length,2);
		lean=base[0]+get(corpusCandidate,consumers+"wit-aliases.lean").toString()+"\nend Structured"+base[1];await writeFile(join(dir,"Structured.lean"),lean,{flag: "wx"});
		for(const n of ["lean-toolchain","lakefile.toml","package.json"])await writeFile(join(dir,n),get(corpusCandidate,fixture+n),{flag: "wx"});
		for(const [n,v] of [["lean-bridge.exports.json",config],...route==="reviewed"?[["structured.binding-ir.json",review]]:[]])
		{const b=await readFile(join(root,n));assert.equal(b.toString(),canonicalJson(v));await writeFile(join(dir,n),b,{flag: "wx"});}
		tree=(await inspectLeanProject(dir)).sourceTreeSha256;assert.equal(tree,recursivePortableTrees[route]);
	}
	finally
	{await rm(scratch,{recursive: true});}
	const mb=await readFile(join(root,"model.json")),m=JSON.parse(mb),binding=hashBindingIr(m.bindingIr);
	assert.deepEqual([m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256,m.sourceIdentity.modules.find(t=>t.module==="Structured").source.sha256],[binding,tree,sha256(lean)]);
	assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed"?canonicalJson(review):null);
	assert.equal(reviewedContractDifference(review,m.bindingIr),null);const contract=portableRecursiveContract(m.bindingIr);assert.deepEqual(contract,portableRecursiveContract(review));assert.deepEqual(contract,c.contract);
	const handoff=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),runtime=receipt.packages[0].runtimeIdentity;
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(targets).sort());assert.equal(receipt.source.treeSha256,tree);
	assert.deepEqual(receipt.profiles,[{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: runtime}]);
	const identity={tree,model: sha256(mb),binding,receipt: result.receiptSha256,archives: receipt.packages.map(p=>p.artifacts)};assert.deepEqual(c.builds,[identity,identity]);
	for(const pass of ["first","second"])once(route+" "+pass+" portable recursive package set "+identity.receipt);
	const rows={},names=["comparison.json","handoff","lean-bridge.exports.json","model.json","vendor",...route==="reviewed"?["structured.binding-ir.json"]:[]];
	assert.deepEqual(c.unavailable,hosts.filter(h=>!Object.hasOwn(c.runs,h)));assert.deepEqual(Object.keys(c.runs).sort(),hosts.filter(h=>!c.unavailable.includes(h)));
	assert.deepEqual(c.tools.python,["Python 3.11.18","Python 3.12.16"]);for(const [k,rx] of [["ruby",/^ruby 3\.3\.12 /u],["cargo",/^cargo 1\.90\.0 /u],["rustc",/^rustc 1\.90\.0 /u]])assert.match(c.tools[k],rx);
	for(const [h,[ext,target]] of Object.entries(recursivePortableHosts))
	{
		const pkg=receipt.packages.find(p=>p.target===target),archive=pkg.artifacts[0].sha256;
		const o=await openPortableRelease(handoff,pkg,"structured-api","lean_structured","lean-bridge-ordinary-python-package");
		assert.deepEqual(o.members.get(o.base+"component/model.json"),mb);assert.deepEqual(JSON.parse(o.members.get(o.base+"component/binding-ir.json")),m.bindingIr);
		assert.deepEqual([o.embedded.sourceIdentity,o.embedded.bindingIrSha256,o.embedded.runtimeIdentity,sha256(o.members.get(o.base+"runtime.json"))],[m.sourceIdentity,binding,runtime,runtime]);
		const extra=h+"-values."+ext,support=h==="rust"?{}:{[extra]: sha256(get(corpusCandidate,consumers+extra))};
		const facts={archive,inner: o.inner,inventory: hash(o.embedded.files),source: sha256(get(corpusCandidate,consumers+h+"-recursive."+ext)),bounds: sha256(get(verifier,"scripts/fixtures/candidate-portable-recursive/bounds."+ext)),support};rows[h]=facts;
		if(h==="rust")facts.vendor=await checkFinVendor(join(root,"vendor"),o.lock);if(c.unavailable.includes(h))continue;
		const traces=h==="python"?c.runs[h]:[c.runs[h]];if(h==="python")
		{
			const meta=o.members.get(o.distribution+".dist-info/METADATA").toString().split("\n\n",1)[0].split("\n");assert.ok(meta.includes("Requires-Python: >=3.11"));
			const requires=meta.filter(s=>s.startsWith("Requires-Dist: ")).map(s=>s.slice(15));assert.deepEqual(traces.map(t=>[t.version,t.inner,t.requires,t.resolvedOffline]),["3.11.18","3.12.16"].map(v=>[v,o.inner,requires,true]));
			assert.notEqual(traces[0].interpreter,traces[1].interpreter);assert.equal(traces[1].dependency,null);
			if(requires.length)
			{
				assert.deepEqual(requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);const version="4.16.0",dep="typing_extensions-"+version+"-py3-none-any.whl",b=await readFile(join(root,dep));names.push(dep);
				assert.equal(sha256(b),pythonTypingWheels[version]);assert.deepEqual(traces[0].dependency,{name: "typing_extensions",version,archive: dep,bytes: b.length,sha256: sha256(b)});
			}
			else assert.equal(traces[0].dependency,null);
		}
		for(const t of traces)
		{
			checkRecursiveTrace(h,t,facts);
			if(repair)
			{
				if(h!=="ruby")assert.equal(t.inner,o.inner);
				const vendor=h==="rust"?JSON.parse(await readFile(join(root,"vendor/dependencies.json"))):undefined;
				checkPortableResolver("structured-api",{profile: h,trace: t,pkg,client: facts.source,bounds: facts.bounds,vendor,version: t.version,requires: t.requires});
			}
		}
		facts.runs=traces;facts.observation=hash(c.runs[h]);once(route+" "+h+" installed recursive clients "+facts.observation);
	}
	assert.equal(hash(sources),recursivePortableSources);assert.deepEqual(sources,c.sources);assert.deepEqual((await readdir(root)).sort(),names.sort());
	return {route,...identity,contract,runtime,review: c.reviewSha,sourceSet: c.sourceSet,comparison: sha256(raw),tools: c.tools,rows,unavailable: c.unavailable};
}
/**
 * Do not infer installed behavior on an unavailable route from its successful sibling.
 *
 * @param routes - Original first-attempt selections.
 * @param conclusion - Authenticated terminal job conclusion.
 */
export function qualifyPortableRecursive(routes,conclusion)
{
	assert.ok(["success","failure"].includes(conclusion));assert.deepEqual(routes.map(r=>r.route),["ordinary","reviewed"]);
	const [a,b]=routes;for(const k of ["tree","receipt","model","comparison"])assert.notEqual(a[k],b[k]);
	assert.equal(new Set(routes.flatMap(r=>r.archives.flat().map(x=>x.sha256))).size,6);for(const k of ["tools","contract","sourceSet","review"])assert.deepEqual(a[k],b[k]);
	for(const r of routes)
	{assert.deepEqual(Object.keys(r.rows).sort(),hosts);assert.deepEqual(r.unavailable,hosts.filter(h=>!r.rows[h].runs?.length));}
	assert.deepEqual(a.rows.rust.vendor,b.rows.rust.vendor);const qualified=hosts.filter(h=>routes.every(r=>r.rows[h].runs?.length));
	if(conclusion==="success")assert.deepEqual(qualified,hosts);assert.ok(qualified.length);return qualified;
}
