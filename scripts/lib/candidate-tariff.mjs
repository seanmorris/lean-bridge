/** @file Check the precise functions, ownership and results exercised by the five installed Tariff clients. */
import assert from "node:assert/strict";

export const tariffFiles={
	"calls.mjs": "structured-types/tariff-fields.mjs"
	, "typed.mts": "structured-types/tariff-fields.mts"
	, "observer.mjs": "structured-types/tariff-observer.mjs"
	, "observer.d.mts": "structured-types/tariff-observer.d.mts"
	, "host-field.mjs": "structured-types/tariff-host-field.mjs"
	, "host-field.d.mts": "structured-types/tariff-host-field.d.mts"
	, "page.mjs": "javascript-host-record/page.mjs"
	, "worker.mjs": "javascript-host-record/worker.mjs"
};
export const tariffPlacements=["callback/field","closure/field","closure/parameter","closure/callback-result"];
const uint={kind: "primitive",name: "uint32"};
const only=xs=>{assert.equal(xs.length,1);return xs[0];};

/**
 * Verify the staged return is a lease on the same callable that lives in Tariff.quote.
 * The same type can hold a caller-borrowed callback or a Lean-produced function;
 * the installed calls, not this declaration alone, distinguish them.
 *
 * @param ir - Actual component binding IR.
 */
export function tariffContract(ir)
{
	const decl=n=>only(ir.declarations.filter(d=>d.id==="lean:Owned."+n));
	const named=ref=>{assert.equal(ref.kind,"named");return only(ir.types.filter(t=>t.id===ref.id));};
	const tariff={kind: "named",id: "lean:Owned.Tariff"},record=named(tariff);
	assert.deepEqual([record.kind,record.representation],["record","owned"]);
	assert.deepEqual(ir.aggregatePolicy.closureFields,["Owned.Tariff.quote"]);
	const fn=only(record.fields.filter(f=>f.name==="quote")).type,unary=named(fn);
	assert.deepEqual([unary.kind,unary.representation],["callback","identity"]);
	assert.deepEqual(unary.callable.parameters.map(p=>p.type),[uint]);assert.deepEqual(unary.callable.result.type,uint);
	const site=(s,type,ownership,scope)=>assert.deepEqual([s.type,s.ownership,s.lifetime?.scope],[type,ownership,scope]);
	const make=decl("makeTariff"),echo=decl("echoTariff"),pack=decl("packQuote"),apply=decl("applyTariff"),stage=decl("stagedQuote");
	site(make.result,tariff,"lease","explicit");site(echo.parameters[0],tariff,"borrow","call");site(echo.result,tariff,"lease","explicit");
	site(pack.parameters[0],fn,"borrow","call");site(pack.result,tariff,"lease","explicit");site(apply.parameters[0],tariff,"borrow","call");
	const first=stage.parameters[0],choice=named(first.type);assert.equal(choice.kind,"callback");site(first,first.type,"borrow","call");
	assert.deepEqual(choice.callable.parameters.map(p=>p.type),[uint]);site(choice.callable.result,fn,"lease","explicit");
	return {record: record.id,field: "quote",function: fn.id,chooser: choice.id,placements: [...tariffPlacements]};
}

const applicationField={visits: 2,innerCalls: 2,first: 42,second: 42,recovered: 42};
const calls=base=>({baseline: 0,after: 0,keptValue: base+2,entries: 0,stageCalls: 1,stagedValue: base+4,nextValue: 42,applicationField});
const observed=({held,...values},expected)=> {
	assert.ok(Number.isSafeInteger(held) && held>0,"Observer must see a live lease before disposal");
	assert.deepEqual(values,expected);
};
/**
 * Check each browser context independently, including the alternate input from React and the worker.
 *
 * @param results - Public page, mounted React button and dedicated worker observations.
 */
export function checkTariffBrowser(results)
{
	assert.deepEqual(Object.keys(results).sort(),["page","react","worker"]);
	for(const [host,n] of [["page",40],["react",71],["worker",71]]) observed(results[host],calls(n));
}
/**
 * Demand emitted TS execution, error recovery, live counts and exact caller bytes.
 *
 * @param report - Original five-host report from the relocated handoff.
 * @param sources - Caller and observer hashes read independently from the pinned candidate.
 */
export function checkTariffReport(report,sources)
{
	assert.deepEqual(Object.keys(sources).sort(),Object.keys(tariffFiles).sort());
	for(const v of Object.values(sources)) assert.match(v,/^[a-f0-9]{64}$/u);
	assert.deepEqual(report.sourceHashes,sources);observed(report.node,calls(40));
	observed(report.typescript,{value: 42,entries: 0,baseline: 0,after: 0,applicationField});
	checkTariffBrowser(report.browser);
}
