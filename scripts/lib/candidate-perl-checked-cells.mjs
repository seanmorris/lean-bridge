/** @file Validate the compact replay before deriving any exact Perl inventory position. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {perlCallbackInstallKeys,perlCallbackOutcome,perlCallbackPins,perlCallbackCases} from "./candidate-perl-checked-callbacks.mjs";
import {callbackFinReviewedIr} from "../../tests/helpers/callback-fin-fixture.mjs";
import {managedCallbackFinContract} from "./candidate-managed-callback-fin.mjs";
import {languageFinContract} from "./candidate-language-fin.mjs";

const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),routes=["ordinary","reviewed"];
/**
 * Validate the installed evidence for checked Perl callbacks.
 *
 * @param kind - Checked callback suite to verify.
 * @param r - Recorded package and application evidence for checked Perl callbacks.
 * @param origin - Expected producer and original upload identities.
 */
export function checkedPerlReceiptKeys(kind,r,origin)
{
	const {schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}=r,pin=perlCallbackPins[kind],keys=[];
	assert.deepEqual([schemaVersion,candidate,verifier,r.scope],[1,corpusCandidate,origin.verifier,"installed-perl-callback-"+kind]);
	assert.equal(r.comparison,hash({schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}));hex(r.log);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[origin.run,origin.job,1]);
	const names=["control","first-ordinary","first-reviewed","second-ordinary","second-reviewed"],uploads=r.hosted.uploads;
	assert.deepEqual(Object.keys(uploads).sort(),names);assert.equal(new Set(names.map(n=>uploads[n].upload)).size,5);
	for(const n of names)
	{const u=uploads[n];assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0);assert.ok(Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(n==="control"?16:220)*1024**2);assert.match(u.digest,/^sha256:[0-9a-f]{64}$/u);}
	assert.deepEqual([hash(inputs),callers,routes.map(s=>authors[s].tree)],[pin.inputs,{perl: pin.caller},pin.trees]);
	assert.equal(authors.ordinary.review,null);hex(authors.reviewed.review);assert.equal(authors.ordinary.source,authors.reviewed.source);hex(authors.ordinary.source);
	assert.deepEqual(trials.map(t=>t.pass),["first","second"]);assert.deepEqual(trials[0].packs,trials[1].packs);
	assert.notEqual(trials[0].packs.ordinary.receipt,trials[0].packs.reviewed.receipt);
	const coverage={caller: pin.caller,sites: {}};
	if(kind==="fin")
	{
		const ir=callbackFinReviewedIr(),c=languageFinContract(ir);assert.deepEqual(contract,managedCallbackFinContract(ir));
		coverage.sites={"callback-parameter": {boundedClosure: c.scaler,hostCallback: c.visit,bounds: [10,5]},field: {record: c.tile,member: "digit",bound: 5}};
	}else
	{
		assert.equal(kind,"subtype");const constructor="CallbackSubtypes.checkedPositive",result={declaration: "lean:CallbackSubtypes.callHost",position: "result",carrier: {kind: "primitive",name: "nat"},refinement: {kind: "subtype",constructor: null}};
		assert.deepEqual(contract,{callback: {shape: "subtype",constructor,positions: ["callback-parameter","callback-result"],payload: ["nat"]},exportResult: result});
		coverage.sites={"callback-parameter": {constructor},"callback-result": {constructor},result};
	}
	assert.deepEqual(r.coverage,coverage);
	for(const t of trials)
	{
		[t.tap,t.report,t.retained].forEach(hex);assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.traces).sort(),routes);
		for(const route of routes)
		{
			const g=t.packs[route],expected=perlCallbackInstallKeys(),proof=t.traces[route];assert.deepEqual(Object.keys(proof).sort(),[...expected].sort());Object.values(proof).forEach(hex);
			assert.deepEqual([g.route,g.tree,g.caller],[route,authors[route].tree,pin.caller]);[g.receipt,g.binding,g.runtime].forEach(hex);
			assert.deepEqual(Object.keys(g.packages).sort(),["component","runtime"]);const {component,runtime}=g.packages;
			assert.equal(component.name,"LeanBridge-"+perlCallbackCases[kind].module);assert.equal(component.version,"1.000");assert.equal(runtime.name,"LeanBridge-Runtime");
			assert.deepEqual(component.requires,[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]);assert.deepEqual(runtime.requires,[]);
			for(const p of [component,runtime])
			{assert.equal(p.runtime,g.runtime);[p.manifest,p.fileSet,p.archive.sha256].forEach(hex);assert.ok(p.archive.bytes>0);assert.equal(p.archive.path,"archives/"+p.name+"-"+p.version+".tar.gz");}
			assert.deepEqual(g.observed.map(v=>v.configuration+"/"+v.mode),expected);
			const interpreters=new Map();for(const v of g.observed)
			{
				perlCallbackOutcome(kind,v.outcome);hex(v.interpreter);const threaded=v.configuration.endsWith("-threaded");
				assert.deepEqual([v.abi.api_revision,v.abi.api_version,v.abi.ivsize,v.abi.ptrsize,v.abi.useithreads??"",v.abi.usemultiplicity??""],["5",v.configuration.split(".")[1],"8","8",threaded?"define":"",threaded?"define":""]);
				if(interpreters.has(v.configuration))assert.equal(v.interpreter,interpreters.get(v.configuration));interpreters.set(v.configuration,v.interpreter);
			}
			assert.equal(new Set(interpreters.values()).size,4);
		}
	}
	for(const route of ["ordinary-source","reviewed-ir"])for(const pos of Object.keys(coverage.sites))keys.push(["perl",kind,route,pos].join("/"));
	return keys;
}

const accepted={
	fin: {
		key: "perlCallbackFin"
		, name: "perl-callback-fin"
		, verifier: "5c3986a1040b6bd33196d66181d4b41beb7b91d4"
		, run: 48264298767
		, job: 148165677273
		, receipt: "e1bc00e6fe91647d250d42d31b71e5e26ec4343a7b620c99b2bd8b1922b36250"}
	, subtype: {
		key: "perlCallbackSubtype"
		, name: "perl-callback-subtype"
		, verifier: "5c3986a1040b6bd33196d66181d4b41beb7b91d4"
		, run: 48261845236
		, job: 148157415192
		, receipt: "a852512a1d58f4ae611b13b3b8c9e5d2155655080cc8ce35b2e347227e203efb"}
};
/**
 * Register verified positions for checked Perl callbacks.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPerlCheckedCells(exact,ledger,read)
{
	const pending=new Map();
	for(const [kind,p] of Object.entries(accepted))
	{
		const pin=ledger[p.key];if(!pin)continue;
		const raw=read(p.name),r=JSON.parse(raw);
		assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),p.receipt);assert.equal(pin.sha256,p.receipt);
		assert.equal(r.comparison,pin.comparison);assert.equal(r.log,pin.log);assert.deepEqual(r.hosted,pin.hosted);
		assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
		for(const key of checkedPerlReceiptKeys(kind,r,p))
		{
			assert.ok(!exact.has(key)&&!pending.has(key),key);
			pending.set(key,{evidence: p.name,voComment: pin.voComment});
		}
	}
	for(const [key,evidence] of pending)exact.set(key,evidence);
	return pending.size;
}
