/** @file Join real cold-build captures, exact Claim packages and independent stock executions; never infer coverage from a green producer alone. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {fieldHosts,fieldRoutes,checkPortableOwnedObservation} from "./candidate-portable-owned-fields.mjs";
import {checkPortableOwnerCapture} from "./repaired-portable-owner-builds.mjs";
import {checkPortableOwnerControls,checkPortableOwnerStock,portableOwnerOriginal} from "./portable-owner-controls.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const keys=(v,names)=>assert.deepEqual(Object.keys(v).sort(),[...names].sort());
export const portableOwnerControlHash="eb97c5aba0e3facde5721905c547023ed48abd194a0f3c05eb37c6d0b1dc2709";
export const portableOwnerProducer={verifier: "76249e3fb01531ce0367d1890fbef88dbfcf50fd",run: 49221485344,job: 151423892221};
export const portableOwnerUploads={
	control: {upload: 16723161222,bytes: 1508446,digest: "sha256:d66fc37065204d0e71f4d0c7cc6ea2dfef89693c1608f4a05850a3e557d0761e"}
	, "ordinary-full": {upload: 16722363629,bytes: 160578236,digest: "sha256:4637247f429f25af9ac57f0fe0026bff9574d73fa7ffd2cf9af8b81ca95e33fd"}
	, "ordinary-result-only": {upload: 16722567735,bytes: 160322358,digest: "sha256:72f8b899e6d01be59c17f67b94d75c8be4b11c34f011f1e7881f428a240dd606"}
	, "reviewed-full": {upload: 16722444415,bytes: 160591294,digest: "sha256:2fa09c139eae43b9f66bed95c94cb88dc536ea3e1b13617a351881d0ddd1f9c2"}
	, "reviewed-result-only": {upload: 16722319908,bytes: 160328485,digest: "sha256:e09ee6a7456642e220df9244dbea09a5479e5d1cf51392905f996eba171a73f6"}
};
/**
 * Each Rust deployment binds its own two executable digests. Only those caller binaries may
 * differ between independent stock builds: their compiler embeds the temporary build roots.
 * The exact executable key set is checked before omitting it from cross-build comparison.
 *
 * @param host - Selected stock language.
 * @param before - Independently executed historical stock trace.
 * @param after - Independently executed repaired stock trace.
 */
export function comparePortableOwnerStock(host,before,after)
{
	assert.ok(fieldHosts.includes(host));
	const comparable=v=>{
		const copy=structuredClone(v);
		if(host==="rust")for(const t of copy.trials)
		{
			keys(t.executables,["consumer","bounds"]);for(const d of Object.values(t.executables))hex(d);assert.notEqual(t.executables.consumer,t.executables.bounds);delete t.executables;
		}
		return copy;
	};
	assert.deepEqual(comparable(after),comparable(before));
}
/**
 * Validate the exact hosted lane and closed upload set; accepted raw-receipt pins are a separate final ledger gate.
 *
 * @param origin - Authenticated upload metadata and compiler-capture comparison.
 */
export function checkPortableOwnerProducerOrigin(origin)
{
	keys(origin,["hosted","log","comparison","control"]);const h=origin.hosted,p=portableOwnerProducer;
	keys(h,["run","job","attempt","uploads"]);assert.deepEqual([h.run,h.job,h.attempt],[p.run,p.job,1]);hex(origin.log);hex(origin.comparison);
	assert.deepEqual([origin.log,origin.comparison],["8f51a97b61520b4e9b61ad41f329b2960b727425bb08f81ac2ed81d4da203004","dcdfef5fb433463ec2059dbd74ec3a9e1ff54d8c973c30dc32bc86e16358f744"]);
	keys(h.uploads,["control",...fieldRoutes]);const ids=new Set();
	for(const [name,u] of Object.entries(h.uploads))
	{
		keys(u,["upload","bytes","digest"]);assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&!ids.has(u.upload));ids.add(u.upload);assert.ok(Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(name==="control"?16:384)*2**20);assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);
	}
	assert.deepEqual(h.uploads,portableOwnerUploads);
	const c=origin.control;keys(c,["schemaVersion","candidate","verifier","inputs","trials","captures"]);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier],[1,product,p.verifier]);assert.equal(hash(c),origin.comparison);
	const old=portableOwnerOriginal();assert.deepEqual(c.inputs,old.inputs);assert.deepEqual(c.trials.map(t=>[t.pass,t.python]),[["first","3.11.18"],["second","3.12.16"]]);
	for(const [i,t] of c.trials.entries())
	{
		keys(t,["pass","python","tap","report","cases"]);hex(t.tap);hex(t.report);assert.deepEqual(t.cases,old.trials[i].cases);
	}
	assert.notEqual(c.trials[0].report,c.trials[1].report);assert.notEqual(c.trials[0].tap,c.trials[1].tap);keys(c.captures,["first","second"]);
	for(const pass of ["first","second"])
	{
		keys(c.captures[pass],fieldRoutes);
		for(const v of Object.values(c.captures[pass]))
		{
			keys(v,["capture","data"]);hex(v.capture);hex(v.data);
		}
	}
	return c;
}
/**
 * Check all original field, rejection, recovery and lifecycle observations from one hosted pass.
 *
 * @param row - Actual source-free hosted execution report.
 * @param route - Ordinary/reviewed and full/result-only API mode.
 * @param python - Expected interpreter floor for this pass.
 * @param data - Actual canonical compiler outputs.
 * @param expected - Authenticated comparison entry for this pass.
 */
function checkHostedRow(row,route,python,data,expected)
{
	keys(row,["authorRoute","bindingIrSha256","componentReceipts","constructorRejectionAndRecovery","dependencies","deterministicReassembly","earlyAndLateRejection","exactApiMode","handoffRemovedBeforeRelocatedExecution","hostCallbackRecovery","lifecycle","mixedOwnedAndCopiedTransport","mode","observations","packageSetReceipt","profiles","reassembled","relocatedInstallation","retainedPackageSet","returnedClosureRecovery","route","sourceFreeInstallation","sourceUnchanged","transferredInputCheckedBeforeHandoff","unchangedRejectedInputs","versions"]);
	const full=route.endsWith("-full"),receipt=data.receipt;
	assert.deepEqual([row.route,row.mode,row.authorRoute,row.profiles,row.bindingIrSha256],[route,full?"full":"result-only",route.startsWith("ordinary-")?"ordinary":"reviewed",fieldHosts,data.model.bindingIrSha256]);
	assert.deepEqual(row.packageSetReceipt,receipt);assert.deepEqual(row.dependencies,data.dependencies);
	for(const k of ["sourceUnchanged","sourceFreeInstallation","relocatedInstallation","handoffRemovedBeforeRelocatedExecution","deterministicReassembly","exactApiMode"])assert.equal(row[k],true,k);
	for(const k of ["constructorRejectionAndRecovery","earlyAndLateRejection","unchangedRejectedInputs","hostCallbackRecovery","mixedOwnedAndCopiedTransport","returnedClosureRecovery","transferredInputCheckedBeforeHandoff"])assert.equal(row[k],full,k);
	assert.deepEqual(row.lifecycle,{python: "gc-finalizer-plus-explicit-close",ruby: "gc-finalizer-plus-explicit-close",rust: "drop-plus-explicit-close"});
	const artifacts=receipt.packages.flatMap(p=>p.artifacts);assert.deepEqual(row.retainedPackageSet,{path: "evidence/combined-"+hash(fieldHosts).slice(0,12)+"/"+route+"/handoff",receiptSha256: hash(receipt),archives: 3,archiveBytes: artifacts.reduce((n,a)=>n+a.bytes,0),files: [...artifacts.map(a=>a.path),"package-set-receipt.json","package-set-receipt.json.sha256"].sort()});
	for(const group of ["observations","componentReceipts","reassembled","versions"])keys(row[group],fieldHosts);
	const hosts={};for(const host of fieldHosts)
	{
		assert.deepEqual(row.componentReceipts[host],data.component);hosts[host]=checkPortableOwnedObservation(row,host,full,python);
	}
	assert.deepEqual({receipt: hash(receipt),tree: data.model.sourceIdentity.sourceTreeSha256,binding: row.bindingIrSha256,hosts},expected);
}
/**
 * Require all four API modes on all three hosts, including both Python floors. This validates
 * evidence but deliberately returns no matrix keys: archive/run/raw-receipt pins must be
 * admitted by the final ledger wrapper after the actual repaired executions are complete.
 *
 * @param control - Actual complete stock historical acceptance.
 * @param r - Actual complete repaired compiler, archive and stock acceptance.
 */
export function checkPortableOwnerInstalls(control,r)
{
	checkPortableOwnerControls(control);assert.equal(hash(control),portableOwnerControlHash);
	keys(r,["schemaVersion","scope","product","verifier","original","inputs","origin","routes"]);
	assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier,r.original],[1,"stock-repaired-portable-claim-fields",product,portableOwnerProducer.verifier,portableOwnerControlHash]);
	assert.deepEqual(r.inputs,control.inputs);const comparison=checkPortableOwnerProducerOrigin(r.origin);assert.deepEqual(comparison.inputs,r.inputs);keys(r.routes,fieldRoutes);const roots=new Set();
	for(const route of fieldRoutes)
	{
		const v=r.routes[route],before=control.routes[route];keys(v,["authority","receipt","dependencies","opened","hosts","builds","rows"]);
		assert.deepEqual([v.authority,v.receipt,v.dependencies,v.opened],[before.authority,before.receipt,before.dependencies,before.opened]);keys(v.hosts,fieldHosts);keys(v.rows,["first","second"]);
		assert.equal(v.builds.length,2);assert.deepEqual(v.builds[0].data,v.builds[1].data);
		for(const [i,pass] of ["first","second"].entries())
		{
			const b=v.builds[i];keys(b,["capture","data"]);assert.deepEqual([b.capture.route,b.capture.pass],[route,pass]);checkPortableOwnerCapture(b.capture,b.data,roots);
			assert.deepEqual(comparison.captures[pass][route],{capture: hash(b.capture),data: hash(b.data)});
			assert.deepEqual(b.data.receipt,v.receipt);assert.deepEqual(b.data.dependencies,v.dependencies);checkHostedRow(v.rows[pass],route,i?"3.12.16":"3.11.18",b.data,comparison.trials[i].cases[route]);
		}
		for(const host of fieldHosts)
		{
			checkPortableOwnerStock(route,host,v.hosts[host],v.receipt,v.dependencies,v.authority);comparePortableOwnerStock(host,before.hosts[host],v.hosts[host]);
		}
	}
	assert.equal(roots.size,16);return r;
}
/**
 * Count only Claim.holder on the three host/author pairs. Result-only APIs, Python floors,
 * repeated calls and relocations are acceptance requirements, not additional matrix sites.
 * Grant's already-qualified Subtype fields must not be counted again by this resource gate.
 *
 * @param control - Actual complete historical stock acceptance.
 * @param r - Actual complete repaired compiler, archive and stock acceptance.
 * @param occupied - Installed matrix sites already credited by other suites.
 */
export function portableOwnerFieldCases(control,r,occupied)
{
	checkPortableOwnerInstalls(control,r);
	const result=["ordinary-source","reviewed-ir"].flatMap(route=>fieldHosts.map(host=>[host,"resource",route,"field"].join("/")));
	assert.equal(new Set(result).size,6);for(const key of result)assert.ok(!occupied.has(key),"already counted: "+key);return result;
}
/**
 * Admit only the completed, pinned repaired acceptance and separately executed historical controls.
 *
 * @param control - Canonical historical stock receipt bytes.
 * @param raw - Canonical repaired stock receipt bytes.
 * @param occupied - Installed matrix sites already credited by other suites.
 */
export function installedPortableOwnerFields(control,raw,occupied)
{
	assert.equal(sha256(control),portableOwnerControlHash);assert.equal(sha256(raw),"06b8a35989173e3bbf96c5625c726053fd80ab6bf2a4f6492a7c08c3b7c93841");
	const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));return portableOwnerFieldCases(c,r,occupied);
}
