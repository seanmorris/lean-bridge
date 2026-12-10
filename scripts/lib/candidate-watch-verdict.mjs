/** @file Judge two actual Watch installations, without treating a successful relink as a repaired binary. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const keys=["canonical-ordinary","canonical-reviewed","pollable-ordinary","pollable-reviewed"];
const digest=o=>sha256(canonicalJson(o));

/**
 * Distinguish a complete initial install, the unchanged binary's move, and a diagnostic relink.
 *
 * @param row - Observed installed application and verified archive identities.
 * @param key - ABI and source route.
 */
function observation(row,key)
{
	const canonical=key.startsWith("canonical"),c=row.checks;
	assert.equal(row.profile,canonical?"native-wit-canonical-task-v1":"native-wit-task-v1");
	for(const hash of [row.archive,row.receipt,row.tree,row.api,c.client])assert.match(hash,/^[0-9a-f]{64}$/u);
	if(key.endsWith("-reviewed"))assert.match(row.reviewed,/^[0-9a-f]{64}$/u);else assert.equal(row.reviewed,null);
	assert.equal(c.before,canonical?"4":"pollable cursor: item, end, IO error, typed error, four closes");
	const libs=["liblbc_watch.so","liblean_bridge_native.so","libleanshared.so","libwasmtime.so"];
	if(!canonical)libs[0]="libwatch_wasmtime.so";
	assert.deepEqual(Object.keys(c.startup.before).sort(),libs.map(l=>"lib/"+l).sort());
	for(const hash of Object.values(c.startup.before))assert.match(hash,/^[0-9a-f]{64}$/u);
	let status;
	if(c.relocated===true)
	{
		assert.equal(c.after,c.before);assert.deepEqual(c.startup.after,c.startup.before);
		const search=c.runpath.flatMap(r=>r.split(":"));
		status=search.every(s=>/^\$(?:ORIGIN|\{ORIGIN\})(?:\/|$)/u.test(s))?"passed":"nonportable-search-path";
	}
	else
	{
		assert.deepEqual([canonical,c.relocated,c.exit,c.unresolved,c.relinked,c.startup.after],[false,false,127,"libwatch_wasmtime.so",c.before,null]);
		status="linked-caller-failed-after-move";
	}
	return {status,archive: row.archive,receipt: row.receipt,runpath: c.runpath,startup: c.startup};
}

/**
 * A two-build comparison of the fixed Watch workload only, not a candidate-wide release certificate.
 *
 * @param revision - Explicit producer revision selected by the operator.
 * @param reports - Two independent downstream observations.
 */
export function watchDeploymentVerdict(revision,reports)
{
	assert.match(revision,/^[0-9a-f]{40}$/u);assert.equal(reports.length,2);
	const rounds=reports.map(r=>{
		assert.equal(r.candidate,revision);assert.deepEqual(Object.keys(r.rows).sort(),keys);
		return Object.fromEntries(keys.map(k=>[k,observation(r.rows[k],k)]));
	});
	const digests=reports.map(digest),identical=digests[0]===digests[1];
	const passed=identical&&rounds.every(r=>keys.every(k=>r[k].status==="passed"));
	return {
		schemaVersion: 1,scope: "local-two-build-watch-default-deployment"
		, candidate: revision,status: passed?"passed":"blocked",identical
		, reportDigests: digests,rounds
	};
}
