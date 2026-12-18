/** @file The two Station.Panel types are different public APIs; preserve each host's own field order. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostRecordInputs} from "./candidate-host-record-inputs.mjs";
export const stationLanes={
	php: {
		host: "php-native"
		, target: "php-native"
		, profile: "native-php-host-v1"
		, family: "composer"
		, name: "lean-bridge/workshop"
		, file: "lean-bridge-workshop-1.0.0-linux-x86_64.zip"
		, entry: "src/Api.php"
		, test: "installed Composer packages preserve application objects in Lean records"
		, output: "PHP panel: object identity, strings and large Nat, two-record prevalidation, partial-output cleanup, original exception, independent clone, captured fields and last release"
		, fields: ["primary_meter","caption","limit","serial","backup_meter"]
		, method: "swap"
		, helpers: ["php-io-install","brick-math"]}
	, ruby: {
		host: "ruby"
		, target: "rubygems"
		, profile: "native-ruby-host-v1"
		, family: "rubygems"
		, name: "workshop"
		, file: "workshop-1.0.0-x86_64-linux.gem"
		, entry: "lib/lean_bridge/workshop.rb"
		, test: "installed MRI gems keep the original application objects in compiled records"
		, output: "installed Ruby panel: original objects, two borrowed records, checked inputs, exact exception, alias and lifetime"
		, fields: ["active_meter","threshold","spare_meter"]
		, method: "switchMeters"
		, helpers: []}
};
// Fingerprints of complete input inventories on the frozen candidate, obtained before either hosted build.
export const stationInputPins={
	php: "0763d0c4cb8a1827ab331a46a0e2fb38511662d11d3a2c86866227ad95beee83"
	, ruby: "c811272976bbe155b89d5dc11e75c3baaa845b6e22efd1e1a8856a0c7b8f9298"
};
/**
 * Identify public Station fields for one language.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param ir - Public binding IR for this author route.
 */
export function stationFieldSites(lane,ir)
{
	const s=stationLanes[lane];assert.ok(s);assert.equal(ir.schemaVersion,4);
	const get=(xs,id)=>{const hits=xs.filter(x=>x.id===id);assert.equal(hits.length,1,id);return hits[0];};
	const record=get(ir.types,"lean:Station.Panel"),host=get(ir.types,"host:meter.Box");
	assert.deepEqual([record.kind,record.representation,record.aggregate.ownership,host.kind,host.representation,host.host.targets],["record","owned","lease","resource","identity",[lane]]);
	assert.deepEqual(record.fields.map(f=>f.name),s.fields);const members=[record.fields[0],record.fields.at(-1)];
	for(const f of members)assert.deepEqual([f.type,f.mutability],[{kind: "named",id: host.id},"immutable"]);
	const method=get(ir.declarations,"lean:Station."+s.method),named={kind: "named",id: record.id};
	assert.deepEqual([method.parameters.map(p=>p.type),method.parameters[0].ownership,method.result.type,method.result.ownership],[[named],"borrow",named,"lease"]);
	return {record: record.id,members: members.map(f=>f.name),type: host.id,declaration: method.id,position: "field"};
}
/**
 * Collect the Station author and application inputs for the selected release.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param get - Read the named input from the candidate.
 * @param repaired - Select the repaired release inputs.
 */
export function stationInputs(lane,get,repaired=false)
{
	assert.equal(typeof repaired,"boolean");
	const s=stationLanes[lane],inputs=hostRecordInputs(lane,get),sources={};
	for(const path of [
		inputs.test
		, inputs.clients[s.host].path
		, "tests/fixtures/"+lane+"-host-record/Workshop.lean"
		, "LICENSE"
		, ...["lean-toolchain","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json"].map(n=>"tests/fixtures/ruby-host-meter/"+n)
		, ...["offline-author-cli","lake-workspace","native-effect-consumers","package-set",...s.helpers].map(n=>"tests/helpers/"+n+".mjs")])sources[path]=sha256(get(path));
	assert.equal(sources[inputs.test],inputs.testSha);assert.equal(sources[inputs.clients[s.host].path],inputs.clients[s.host].sha256);
	const result={...inputs,sources};let control=result;
	if(repaired)
	{
		const runner="tests/helpers/native-effect-consumers.mjs";assert.equal(sources[runner],"3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285");
		control={...result,sources: {...sources,[runner]: "7a2b3469f976d29de40b044f48317576d5553e331f2b2b1d87d294a6c1801651"}};
	}
	assert.equal(stationHash(control),stationInputPins[lane],lane+" frozen Station input inventory");return result;
}
/**
 * Hash a canonical Station observation.
 *
 * @param v - Value to encode in canonical form.
 */
export const stationHash=v=>sha256(canonicalJson(v));
