/** @file Reconstruct the installed Ticket observations from each independently replayed host group. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fieldFiles} from "./candidate-managed-fields.mjs";
import {exchangePrograms} from "./candidate-exchange-placements.mjs";
import {portableFieldFiles} from "./candidate-portable-fields.mjs";
import {portableExchangeHosts,portableExchangePositions,portableRustSource} from "./candidate-portable-exchange.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {managedExchangeProducer,repairedManagedExchangeProducer,successorManagedFields} from "./successor-managed-exchange.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {portableExchangeProducer,repairedPortableExchangeProducer,portableFieldRepair,restoredPortableFields,successorPortableFields} from "./successor-portable-exchange.mjs";
import {portableResumeInput} from "./successor-portable-resume.mjs";

const hash=o=>sha256(canonicalJson(o)),routes=["ordinary","reviewed"];
// Normal (including shallow) checkouts already have the pinned bytes. Read the exact
// Git object only if a later edit or sparse checkout means the file is no longer there.
const text=(p,revision,expected)=>{
	digest(expected);
	try
	{
		const bytes=readFileSync(new URL("../../"+p,import.meta.url));
		if(sha256(bytes)===expected)return bytes.toString("utf8");
	}
	catch(error)
	{if(error.code!=="ENOENT")throw error;}
	const blob=execFileSync("git",["show",revision+":"+p],{cwd: new URL("../../",import.meta.url)});
	assert.equal(sha256(blob),expected,p);return blob.toString("utf8");
};
const authorSource="a758f8e7a4210d99fe965aa06c4b42006df3c087c70f2bde8d0e1403c30a98fb";
const digest=s=>assert.match(s,/^[0-9a-f]{64}$/u);
export const exchangeReceiptPins={
	managed: {digest: "cf41529ac5789876d3b7914e382792667fd858dfbbff1e60da45e86a892defab",run: 48942048030,job: 150529091621,uploads: "c23e4542b0caed379ce32065d666403f5b46d089cc98e74f398687184b1fad77"}
};
/**
 * Fail closed on a successful but unrelated run, a substituted upload or any change to the saved receipt.
 *
 * @param family - Independently selected pinned job.
 * @param r - Parsed, canonical receipt.
 */
export function pinnedExchangeObservation(family,r)
{
	assert.ok(Object.hasOwn(exchangeReceiptPins,family));const pin=exchangeReceiptPins[family];
	assert.deepEqual([r.run,r.job,hash(r.pins),hash(r)],[pin.run,pin.job,pin.uploads,pin.digest]);
	return successorExchangeObservation(family,r);
}
/**
 * Check the actual ownership checkpoints in the compact exchange receipt. Different runtimes
 * have different idle counts; they all have to release their last lease at shutdown.
 *
 * @param host - Public consumer.
 * @param facts - Independently replayed original exchange caller for one author route.
 */
function checkLease(host,facts)
{
	if(Object.hasOwn(portableExchangeHosts,host))
	{
		const rust=host==="rust",idle=rust?[0,0,0,0,0,0,0]:[1,1,1,1,1,1,0];
		assert.equal(facts.floors.length,host==="python"?2:1);
		for(const f of facts.floors)
		{
			assert.deepEqual(f.ownership,idle);assert.deepEqual(f.ticketOwnership,rust?null:idle);
			if(rust)
			{
				assert.ok(Number.isSafeInteger(f.held)&&f.held>0);
				const expected="transferred=[1, 43, 72, 4294967294]; rejected=4; recovered=4\n";
				assert.deepEqual([f.rustTicket.program,f.rustTicket.first,f.rustTicket.second],[portableRustSource,expected,expected]);
			}
		}
		return;
	}
	const {baseline,closed,held,values}=facts.observations;
	assert.ok(Number.isSafeInteger(baseline)&&baseline>=0&&Number.isSafeInteger(held)&&held>baseline);assert.equal(closed,0);
	if(host==="dotnet")assert.equal(values,null); // This caller asserts the returned values inside the program.
	else if(host==="php-native")assert.deepEqual(values,{forwarded: 42,after: 43,trace: [0,2,3],replies: [43,72]});
	else assert.deepEqual(values,{forwarded: 42,afterFailure: 43,calls: 3,firstTicket: 43,secondTicket: 72});
}
/**
 * Recompute the positions using source files whose hashes were authenticated at hosted replay.
 * This step does not authenticate a new receipt: the inventory must first pin its entire byte digest.
 *
 * @param family - Independently selected producer family.
 * @param r - Receipt reconstructed from the original hosted uploads.
 * @param [repair] - Authenticate the independent rebuilt managed or portable release.
 */
export function successorExchangeObservation(family,r,repair=false)
{
	assert.ok(["managed","portable"].includes(family));const portable=family==="portable";
	const verifier=portable?(repair?repairedPortableExchangeProducer:portableExchangeProducer):(repair?repairedManagedExchangeProducer:managedExchangeProducer),files=portable?portableFieldFiles:fieldFiles;
	const scope=family+"-exchange";
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.attempt,r.conclusion,r.unavailable],[1,(repair?"repaired-installed-":"successor-installed-")+scope,repair?workshopPackageProduct:successorNpmProduct,verifier,1,"success",[]]);
	assert.ok([r.run,r.job].every(n=>Number.isSafeInteger(n)&&n>0));digest(r.log);
	const uploadKeys=["author",...routes,"fields",...portable?["python","ruby","rust","vendor"]:["dotnet","jvm","php"]];
	assert.deepEqual(Object.keys(r.pins).sort(),uploadKeys.sort());
	const uploads=Object.values(r.pins);assert.equal(new Set(uploads.map(p=>p.upload)).size,uploads.length);
	for(const {upload,bytes,digest: zip} of uploads)
	{assert.ok([upload,bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.match(zip,/^sha256:[0-9a-f]{64}$/u);}
	const input={scope: "same-job-"+scope,candidate: r.candidate,verifier,comparison: r.comparisons.author,packed: r.packed,...portable?{vendor: r.vendor}:{}};
	digest(input.comparison);assert.equal(r.fields.parent,hash(input));assert.deepEqual(Object.keys(r.packed).sort(),routes);
	const programs={},tickets={},product=p=>{
		const path="tests/fixtures/"+p;return text(path,r.candidate,r.inputs[path]);
	};
	for(const [h,file] of Object.entries(files))
	{
		programs[h]=text("scripts/fixtures/candidate-"+family+"-fields/"+file,verifier,r.fields.sources[h]);
		if(!portable)
		{tickets[h]=product(exchangePrograms[h]);continue;}
		const ext=portableExchangeHosts[h][1],src=name=>product("structured-types/tariff-"+name+"."+ext);
		tickets[h]={application: src("application-function"),observer: src("incoming-observer"),tickets: h==="rust"?text("scripts/fixtures/candidate-ticket-exchange.rs",verifier,portableRustSource):src("ticket-application")};
	}
	const classify=portable?successorPortableFields:successorManagedFields,rebuilt=classify(input,r.callers,r.fields.reports,programs,tickets,repair);
	assert.deepEqual(r.fields,{parent: hash(input),reports: r.fields.reports,...rebuilt});
	for(const route of routes)
	{
		const p=r.packed[route];assert.equal(p.source,authorSource);assert.deepEqual(p.contract,r.packed.ordinary.contract);
		for(const c of Object.values(r.callers))for(const [host,f] of Object.entries(c.facts[route]))checkLease(host,f);
	}
	assert.equal(rebuilt.positions.length,Object.keys(files).length*24);
	return {family,source: authorSource,contract: r.packed.ordinary.contract,output: rebuilt.commonOutput,positions: rebuilt.positions};
}
/**
 * Compare only the public semantics shared by both target sets, not their target-specific archives.
 *
 * @param managed - Output of the managed replay above.
 * @param portable - Output of the portable replay above.
 */
export function checkExchangeParity(managed,portable)
{
	assert.deepEqual([managed.family,portable.family],["managed","portable"]);
	for(const key of ["source","contract","output"])assert.deepEqual(managed[key],portable[key],"Cross-language exchange mismatch: "+key);
}

export const portableBaseRun=48943098262,portableBaseJob=150532506763;
export {portableBaseDigest} from "./successor-portable-resume.mjs";
/**
 * The field preparation failed after all three installed Ticket callers finished. A failure
 * in an earlier step, an incomplete caller, or a populated field upload is a different case.
 *
 * @param job - Original terminal GitHub job metadata.
 */
export function portableBaseSteps(job)
{
	assert.deepEqual([job.run_id,job.id,job.head_sha,job.status,job.conclusion],[portableBaseRun,portableBaseJob,portableExchangeProducer,"completed","failure"]);
	const after=["Require all portable exchange clients","Verify the fresh portable handoffs for the field callers","Install and relocate the three downstream field callers","Retain successor portable field reports"];
	assert.deepEqual(job.steps.filter(s=>s.conclusion==="failure").map(s=>s.name),[after[1]]);
	assert.deepEqual(job.steps.filter(s=>after.includes(s.name)).map(s=>[s.name,s.conclusion]),after.map((name,i)=>[name,["success","failure","skipped","skipped"][i]]));
}
/**
 * Count only the calls in the three completed original clients, never an unexecuted field caller.
 *
 * @param r - Replayed receipt from the authenticated seven pre-failure uploads.
 */
export function portableBaseObservation(r)
{
	assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.run,r.job,r.attempt,r.conclusion,r.scope,r.unavailable],[1,successorNpmProduct,portableExchangeProducer,portableBaseRun,portableBaseJob,1,"failure","successor-portable-exchange-without-fields",[]]);
	assert.equal(r.fields,undefined);assert.deepEqual(Object.keys(r.pins).sort(),["author","ordinary","python","reviewed","ruby","rust","vendor"]);
	const keys=[],names=Object.keys(portableExchangeHosts).sort(),reports=r.callers;
	assert.deepEqual(Object.keys(reports).sort(),names);assert.deepEqual(Object.keys(r.packed).sort(),routes);
	for(const host of names)
	{
		const [target,ext]=portableExchangeHosts[host],get=name=>{
			const p="tests/fixtures/structured-types/tariff-"+name+"."+ext;return text(p,r.candidate,r.inputs[p]);
		};
		const app=get("application-function"),observer=get("incoming-observer"),ticket=host==="rust"?text("scripts/fixtures/candidate-ticket-exchange.rs",r.verifier,portableRustSource):get("ticket-application");
		const positions=portableExchangePositions(host,app,ticket);
		for(const route of routes)
		{
			const p=r.packed[route],f=reports[host].facts[route][host];assert.equal(p.source,authorSource);
			assert.deepEqual([f.route,f.host,f.tree,f.receipt,f.archive],[route,host,p.tree,p.receipt,p.packages[target].archive]);
			assert.deepEqual([f.program,f.observer,f.ticket,f.positions],[sha256(app),sha256(observer),sha256(ticket),positions]);checkLease(host,f);
			for(const id of positions)
			{const [shape,site]=id.split("/");keys.push([host,shape,route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));}
		}
	}
	assert.equal(new Set(keys).size,54);return keys.sort();
}

export const portableRepairDigest="2e7c057163162d71d7b9d9ab10ad352f869a2da7b1d481bd6adf38ffa4795847";
/**
 * Derive the field-only contribution from the original packages and the relocated clients.
 *
 * @param r - Pinned repair receipt.
 * @param parent - Independently replayed original exchange.
 * @param managed - Authenticated comparison from the four managed callers.
 */
export function portableRepairObservation(r,parent,managed)
{
	const input=portableResumeInput(parent,portableFieldRepair);
	assert.deepEqual([hash(r),r.schemaVersion,r.scope,r.product,r.verifier,r.parent,r.input],[portableRepairDigest,1,"restored-successor-portable-fields",successorNpmProduct,portableFieldRepair,input.parent,hash(input)]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt,r.hosted.upload],[48945798964,150541211872,1,16604617229]);
	const programs={},exchange={};
	for(const [h,[,ext]] of Object.entries(portableExchangeHosts))
	{
		programs[h]=text("scripts/fixtures/candidate-portable-fields/"+portableFieldFiles[h],r.verifier,r.sources[h]);
		const get=name=>{
			const path="tests/fixtures/structured-types/tariff-"+name+"."+ext;return text(path,parent.candidate,parent.inputs[path]);
		};
		exchange[h]={application: get("application-function"),observer: get("incoming-observer"),tickets: h==="rust"?text("scripts/fixtures/candidate-ticket-exchange.rs",parent.verifier,portableRustSource):get("ticket-application")};
	}
	const result=restoredPortableFields(parent,r.reports,programs,exchange),base=new Set(portableBaseObservation(parent));
	assert.deepEqual(result,{sources: r.sources,commonOutput: r.commonOutput,positions: r.positions});
	checkExchangeParity(managed,{family: "portable",source: parent.packed.ordinary.source,contract: parent.packed.ordinary.contract,output: result.commonOutput});
	assert.ok([...base].every(id=>result.positions.includes(id)));
	const added=result.positions.filter(id=>!base.has(id));assert.equal(added.length,18);assert.deepEqual(added,r.added);return added;
}
