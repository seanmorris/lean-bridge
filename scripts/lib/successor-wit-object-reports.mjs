/** @file Bind two independent WIT installations to public calls without inheriting frozen deployment credit. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {checkExchangeReports} from "./candidate-wit-exchange-reports.mjs";
import {meterReports} from "./candidate-wit-meters-replay.mjs";
import {workshopDiagnostic} from "./workshop-diagnostic.mjs";

const controls={
	exchange: ["wit-exchange-local","55d36f22406ce9f1bbeb55467317978533942d4fd012bea6cb4dea025e1cbd38"]
	, meters: ["wit-meters-local","602dc668bce17bf5091cfc9f7c3971f83c82e3c53e1d644cb23c8ed10b34c380"]
	, immediate: ["wit-immediate","10dee034d54ef67f01b4bd3eee3adda986bfc3052dd1a5e41691d5a0ce27dbdd"]
	, delivery: ["wit-delivery","5526f2bfab6347e3df434f53e8c56b8b23831f3c41ea5aebff74b32eb3a9ffa6"]
};
const baseline=async key=>{
	const [name,h]=controls[key],raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	assert.equal(sha256(raw),h);return JSON.parse(raw);
};
/**
 * Match concrete downstream observations, not stack offsets, to prior guest semantics.
 * Payloads, errors, identity and cancellation still come from the new installation.
 *
 * @param effects - Both effects runs from the same relocated Workshop distribution.
 */
export async function checkWorkshopEffects(effects)
{
	assert.deepEqual(Object.keys(effects).sort(),["ordinary","reviewed"]);
	const immediate=await baseline("immediate"),delivery=await baseline("delivery");
	for(const [route,row] of Object.entries(effects))
	{
		assert.deepEqual(Object.keys(row).sort(),["delivery","immediate"]);
		assert.deepEqual(row.delivery,delivery.routes[route].results);
		const got=row.immediate,expected=immediate.routes[route].results;
		assert.deepEqual(Object.keys(got).sort(),Object.keys(expected).sort());
		assert.deepEqual(got.original,expected.original);
		for(const k of ["wrong-import","wrong-message","wrong-io-message","provider-trap"])
		{
			const {diagnostic,...facts}=got[k],{diagnostic: prior,...wanted}=expected[k];assert.deepEqual(facts,wanted);
			assert.deepEqual(diagnostic,workshopDiagnostic(k,prior));
		}
	}
	assert.deepEqual(effects.ordinary,effects.reviewed);
}
/**
 * Accept independent build and caller reports from identical source trees on the pinned product.
 * Archive reassembly and producer authentication are required separately.
 *
 * @param suite - Exchange (Workshop) or fields (Meters with its Gauge peer).
 * @param first - First build author record.
 * @param second - Second build author record.
 * @param client - First moved installation's consumer observations.
 * @param repeat - Second moved installation's consumer observations.
 * @param mode - Omit only for a historical diagnostic control.
 */
export async function witObjectReportPositions(suite,first,second,client,repeat,mode)
{
	assert.ok(suite==="exchange"||suite==="meters");
	const paths=["ordinary-source","reviewed-ir"],b=await baseline(suite);
	if(suite==="meters")
	{
		meterReports(first,second,client,repeat,b,mode);
		return paths.map(p=>"wit-wasi/host-object/"+p+"/field");
	}
	checkExchangeReports(first,second,client,repeat,b,mode);await checkWorkshopEffects(client.effects);
	return paths.flatMap(p=>[
		...client.positions.map(site=>"wit-wasi/host-object/"+p+"/"+site)
		, ...["io","eio","declared-error","task","async-iterator","cancellation"].map(s=>"wit-wasi/"+s+"/"+p+"/signature")
	]).sort();
}
