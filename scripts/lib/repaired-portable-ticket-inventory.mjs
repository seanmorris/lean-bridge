/** @file Bind the two portable Ticket releases, original CI uploads, and independent stock installations. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkNamedPortableTickets} from "./repaired-portable-ticket-installs.mjs";
import {checkExchangeParity,portableBaseDigest,portableBaseObservation,portableRepairDigest,portableRepairObservation,successorExchangeObservation} from "./successor-exchange-observations.mjs";

/**
 * Compare both sets of named-install transcripts. Only Cargo's local build products may differ:
 * their identities are checked separately and the executed outputs still have to match exactly.
 *
 * @param previous - Historical named-install control.
 * @param current - New independent installs of the repaired archives.
 */
export function comparePortableTicketInstalls(previous,current)
{
	const comparable=r=>Object.fromEntries(Object.entries(r.rows).map(([route,hosts])=>[route
		, {...hosts,rust: hosts.rust.map(row=>{
			const {executables,...witness}=row.witness;assert.deepEqual(Object.keys(executables).sort(),["bounds","consumer","observed"]);
			return {...row,witness};
		})}
	]));
	assert.deepEqual(comparable(current),comparable(previous));
}
/**
 * Reconstruct all 54 original and 18 field calls from their respective releases and check
 * the public outcomes against the independently replayed managed runtimes.
 *
 * @param earlier - Historical base, fields and separate installer receipt bytes.
 * @param managed - Repaired managed exchange receipt bytes.
 * @param hosted - Repaired portable job and eight uploaded archives, as replayed.
 * @param named - Separately authenticated current named installations.
 * @param existing - Positions already admitted to the repaired product's inventory.
 */
export function repairedPortableTicketPositions(earlier,managed,hosted,named,existing)
{
	const {base,fields,control}=earlier;
	assert.deepEqual([base,fields,control,managed,hosted].map(raw=>sha256(raw)),[
		portableBaseDigest
		, portableRepairDigest
		, "73f4de14a986d0a7dd2b50b2ea937c32a6e16ffefd78e79e12deb8a207f739c7"
		, "19bc549fc913eb0af6a35d43af7cdb56b980f2e344d6ef71e31204255751c29a"
		, "bc9a615d8d955167c27e07a6bdceb12a42c31226c42a229b74fe9177b1b19394"
	]);
	const before=JSON.parse(base),oldFields=JSON.parse(fields),oldNamed=JSON.parse(control),r=JSON.parse(hosted);
	assert.deepEqual([r.run,r.job,r.log],[49005766242,150732849838,"b82922b6e6471b18d196d7f190222e729daad7928d407fc28b9559202dd2edca"]);
	for(const key of ["inputs","packed","vendor"])assert.deepEqual(r[key],before[key]);
	checkNamedPortableTickets(before,oldFields.reports,oldNamed,true);checkNamedPortableTickets(r,r.fields.reports,named,false);
	comparePortableTicketInstalls(oldNamed,named);
	const peers=successorExchangeObservation("managed",JSON.parse(managed),true),now=successorExchangeObservation("portable",r,true);
	checkExchangeParity(peers,now);
	const original=portableBaseObservation(before),extra=portableRepairObservation(oldFields,before,peers);
	assert.deepEqual(now.positions,[...original,...extra].sort());assert.equal(new Set(now.positions).size,72);
	assert.ok(now.positions.every(p=>!existing.has(p)),"Portable Ticket positions already credited");
	return now.positions;
}
