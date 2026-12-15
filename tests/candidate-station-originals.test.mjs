/** @file Reconstruct the original Station client observations. */
import assert from "node:assert/strict";
import {test} from "node:test";
import {checkStationOrder} from "../scripts/lib/candidate-station-originals.mjs";
import {stationHash as hash} from "../scripts/lib/candidate-station-fields.mjs";

const events=["php","ruby"].flatMap(lane=>[
	...["first","second"].flatMap(pass=>[lane+" station fields "+pass+" started"
		, ...["ordinary","reviewed"].map(r=>lane+"/"+pass+"/"+r+" verified "+hash([lane,r]))])
	, "Verified installed "+lane+" station fields "+hash(lane)
]);
test("each of two hosts has its own ordered first and second build and comparison",()=>{
	const {series,comparison}=checkStationOrder(events);
	for(const lane of ["php","ruby"])
{assert.equal(comparison[lane],hash(lane));assert.deepEqual(series[lane].first,series[lane].second);}
});
test("a missing, duplicated, swapped, or substituted producer result cannot satisfy both builds",()=>{
	for(const lines of [
		events.slice(1)
		, [...events,events[0]]
		, [events[1],events[0],...events.slice(2)]
		, events.toReversed()
		, events.map(l=>l.startsWith("ruby/second/ordinary verified ")?l.replace(hash(["ruby","ordinary"]),hash(["php","ordinary"])):l)
		, events.filter(l=>!l.startsWith("Verified installed ruby"))
		, events.map(l=>l.startsWith("php/first/ordinary verified ")?l+"0":l)]){
		assert.throws(()=>checkStationOrder(lines));
		}
});
