/** @file Admit only the exact installed positions established by two independently verified four-host builds. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {finHosts,finRoutes,managedCallbackFinContract,managedRefinements} from "./candidate-managed-callback-fin.mjs";
import {callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {languageFinContract} from "./candidate-language-fin.mjs";

const hash=o=>sha256(canonicalJson(o)),hex=d=>assert.match(d,/^[0-9a-f]{64}$/u);
const accepted={
	fin: {
		pin: "managedCallbackFin"
		, name: "managed-callback-fin"
		, scope: "installed-four-host-bounded-callbacks"
		, verifier: "65793169e005bb61ee671e032877633131965f0a"
		, run: 48254946272
		, job: 148134235791
		, receipt: "a041100461605dec0194a4b02bd1487a12cf7cc206bbdec1a15d9ba526c817e8"
		, inputs: "8fc5cecfc92a19dcaf0beef20f298bc68902629965a098a8ec2a6cfbe6783b5b"}
	, subtype: {
		pin: "managedCallbackSubtype"
		, name: "managed-callback-subtype"
		, scope: "installed-four-host-subtype-callbacks"
		, verifier: "81b4cc2542ad357e48e152665609d45698fdbc65"
		, run: 48253492183
		, job: 148129395101
		, receipt: "c8a8903f11e344c02e30bdc005a57fb7ab6d2092827af2ae716e058d9e873e7f"
		, inputs: "bea84d1bfeb6177fbf71c07bb198c68ed3bc615daef883a559bb1b91d52919bd"}
};

/**
 * Verify both managed builds for the selected checked callback suite.
 *
 * @param kind - Checked callback suite to verify.
 * @param r - Recorded package and application evidence for checked managed callbacks.
 */
export function checkManagedCallbackBuilds(kind,r)
{
	const spec=managedRefinements[kind];assert.ok(spec);
	const {schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}=r;
	assert.equal(hash({schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}),r.comparison);
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assert.deepEqual(trials[0].packs,trials[1].packs);
	assert.deepEqual(trials[0].closures,trials[1].closures);assert.equal(trials[0].closures.ordinary,trials[0].closures.reviewed);
	assert.notEqual(authors.ordinary.tree,authors.reviewed.tree);assert.equal(authors.ordinary.review,null);hex(authors.reviewed.review);
	if(kind==="subtype")
	{
		assert.deepEqual(contract.callback,{constructor: "CallbackSubtypes.checkedPositive",payload: ["nat"],positions: ["callback-parameter","callback-result"],shape: "subtype"});
		assert.deepEqual(contract.exportResult,{carrier: {kind: "primitive",name: "nat"},declaration: "lean:CallbackSubtypes.callHost",position: "result",refinement: {kind: "subtype",constructor: null}});
	}else
	{
		const review=callbackFinReviewedIr();assert.deepEqual(contract,managedCallbackFinContract(review));
		assert.deepEqual(r.finPositions,languageFinContract(review));assert.equal(r.finPositions.bounds.tileDigit,5);
	}
	for(const [i,h] of finHosts.entries())
	{
		const source="tests/fixtures/callback-"+kind+"-consumers/"+h+"."+["cs","java","kt","php"][i];
		assert.equal(callers[h],inputs[source]);assert.equal(sha256(readFileSync(new URL("../../"+source,import.meta.url))),callers[h]);
	}
	for(const t of trials)
	{
		const report=r.reports[t.pass];assert.equal(hash(report),t.report);hex(t.tap);hex(t.retained);
		assert.deepEqual(report.reports.map(o=>[o.route,o.profile]),finRoutes.flatMap(a=>finHosts.map(h=>[a,h])));
		for(const route of finRoutes)
		{
			const g=t.packs[route];assert.deepEqual([g.route,g.tree],[route,authors[route].tree]);assert.deepEqual(Object.keys(g.packs),["maven","nuget","php-native"]);
			const {maven,nuget,"php-native": php}=g.packs;assert.equal(new Set([maven,nuget,php].map(p=>p.component)).size,1);assert.equal(new Set([maven,nuget,php].map(p=>p.model)).size,1);
			for(const p of [maven,nuget,php])for(const k of ["model","manifest","component","fileSet"])hex(p[k]);
			const rows=report.reports.filter(o=>o.route===route);
			for(const o of rows)
			{
				assert.deepEqual([o.checks,o.consumerSha256,o.bindingIrSha256,o.receiptSha256],[spec.checks,callers[o.profile],g.binding,g.receipt]);
				for(const k of ["sourceRemovedBeforeInstallation","offlineInstall","compilerFreePath","repeatExecution"])assert.equal(o[k],true,k);
			}
			assert.deepEqual([rows[0].sdkFreeRuntime,rows[0].sourceFreeExecution,rows[0].installedAssemblySha256],[true,true,nuget.api]);
			for(const jvm of rows.slice(1,3))assert.deepEqual([jvm.offlineMaven,jvm.runtimeOnly,jvm.componentSha256],[true,true,maven.artifacts.find(a=>a.path.endsWith(".jar")).sha256]);
			assert.equal(rows[1].dependencyClosureSha256,rows[2].dependencyClosureSha256);hex(rows[1].dependencyClosureSha256);
			assert.deepEqual([rows[3].closedComposerInstall,rows[3].relocatedReplay,rows[3].packageFileSetSha256],[true,true,php.fileSet]);
		}
	}
}

/**
 * Validate the installed evidence for checked managed callbacks.
 *
 * @param kind - Checked callback suite to verify.
 * @param r - Recorded package and application evidence for checked managed callbacks.
 */
export function managedCheckedKeys(kind,r)
{
	const policy=accepted[kind],keys=[];assert.ok(policy);
	assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.scope,hash(r.inputs)],[1,corpusCandidate,policy.verifier,policy.scope,policy.inputs]);
	checkManagedCallbackBuilds(kind,r);
	for(const i of finRoutes.keys())for(const h of finHosts)
	{
		// CallHost's direct positive result is new only for C# and native PHP.
		// The callback itself is NOT a direct Subtype parameter.
		// A leased Fin return does not prove that a HOST can supply a bounded
		// reply. Follow the existing language-fin/option-fin split.
		const missing=["dotnet","php-native"].includes(h);
		const positions=kind==="subtype"?["callback-parameter","callback-result",...missing?["result"]:[]]:["callback-parameter",...missing?["field"]:[]];
		for(const pos of positions)keys.push([h,kind,["ordinary-source","reviewed-ir"][i],pos].join("/"));
	}
	return keys;
}

/**
 * Register verified positions for checked managed callbacks.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addManagedCheckedCells(exact,ledger,read)
{
	const pending=[];
	for(const [kind,p] of Object.entries(accepted))
	{
		const pin=ledger[p.pin];if(!pin)continue;
		const raw=read(p.name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.receipt);assert.equal(pin.sha256,p.receipt);
		assert.equal(r.log,pin.log);assert.equal(r.comparison,pin.comparison);assert.deepEqual(pin.hosted,r.hosted);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
		assert.deepEqual([r.hosted.job,r.hosted.run,r.hosted.attempt],[p.job,p.run,1]);const keys=["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"];
		assert.deepEqual(Object.keys(r.hosted.uploads),keys);assert.equal(new Set(keys.map(k=>r.hosted.uploads[k].upload)).size,5);
		for(const k of keys)
		{const u=r.hosted.uploads[k];assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(u.bytes>0 && u.bytes<=(k==="control"?16:220)*1024**2);}
		for(const key of managedCheckedKeys(kind,r))pending.push([key,{evidence: p.name,voComment: pin.voComment}]);
	}
	for(const [key] of pending)assert.ok(!exact.has(key),key);for(const [key,v] of pending)exact.set(key,v);
	return pending.length;
}
