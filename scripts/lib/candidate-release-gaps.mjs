/** @file Join candidate-scoped installed receipts to the pinned type inventory without changing support claims. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { ownedCheckedRecordHostedRoutes as routes } from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import { ownedCheckedRecordPromotionProfiles as hosts } from "../../tests/helpers/owned-checked-record-promotion.mjs";

/**
 * Check each receipt against its VO digest, target and route identity before joining.
 *
 * @param ledger - Pinned candidate and reviewed receipt digests.
 * @param read - Reads one retained receipt by lane.
 */
export function checkedCandidateSlices(ledger, read)
{
	assert.match(ledger.candidate,/^[0-9a-f]{40}$/u);
	assert.deepEqual(ledger.receipts.map(r=>r.lane).sort(),Object.keys(hosts).sort());
	const slices = new Map();
	for(const {lane,voComment,sha256: pin} of ledger.receipts)
	{
		const bytes = read(lane);
		assert.equal(sha256(bytes),pin,"Wrong receipt for "+lane);
		const r = JSON.parse(bytes);
		assert.equal(r.candidate,ledger.candidate);
		const singleJob = ["javascript","php-wasm"].includes(lane);
		const scope = (lane === "javascript" ? "npm" : lane)+"-owned-checked-records";
		assert.equal(r.scope,scope+(singleJob ? "" : "-clean-builds"));
		if(singleJob)
		{
			assert.equal(r.producer.producerCommit,ledger.candidate);
			assert.equal(r.producer.lane,lane);
		}
		else
		{
			assert.equal(r.status,"identical");
			assert.equal(new Set(r.builds.map(b=>b.runId)).size,2);
			assert.ok(r.routes.every(row=>row.differences.length===0));
		}
		assert.deepEqual((singleJob ? r.producer.routes : r.routes).map(row=>row.route),routes);
		for(const profile of hosts[lane])
		{
			assert.ok(!slices.has(profile),"Duplicate host receipt");
			slices.set(profile,[{shape: "checked-record",evidence: "owned-checked-record-"+lane+"-hosted-installed",voComment}]);
		}
	}
	const raw = read("javascript-owned-subtype");
	assert.equal(sha256(raw),ledger.npmOwnedSubtype.sha256,"Wrong supplemental npm receipt");
	const supplemental = JSON.parse(raw);
	assert.equal(supplemental.scope,"owned-subtype-npm-browser");
	assert.equal(supplemental.candidate,ledger.candidate);
	assert.equal(supplemental.replay.producerCommit,ledger.candidate);
	assert.equal(supplemental.sourceReceiptSha256,ledger.receipts.find(r=>r.lane==="javascript").sha256);
	assert.deepEqual(supplemental.replay.profiles,hosts.javascript);
	assert.deepEqual(supplemental.replay.accepted.routes.map(r=>r.route),["ordinary","reviewed"]);
	for(const host of hosts.javascript)
		slices.get(host).push({shape: "subtype",position: "field",evidence: "owned-subtype-javascript-hosted-installed",voComment: ledger.npmOwnedSubtype.voComment});
	return slices;
}

/**
 * Match the new pinned Node receipt only to the profiles, routes and positions it exercised.
 *
 * @param ledger - Current candidate ledger.
 * @param read - Read the stored receipt bytes.
 */
export function nominalNpmSlices(ledger, read)
{
	const raw = read("nominal-subtype-npm");
	assert.equal(sha256(raw),ledger.nominalSubtypeNpm.sha256,"Wrong Node nominal-Subtype receipt");
	const r = JSON.parse(raw), hosts = ["node-javascript","node-typescript"];
	assert.equal(r.scope,"nominal-primitive-subtype-npm");
	assert.equal(r.candidate,ledger.candidate);
	assert.deepEqual(r.routes.map(x=>x.route+"-"+x.mode),routes);
	const slices = new Map(hosts.map(host=>[host,[]]));
	for(const row of r.routes)
	{
		assert.equal(row.producerCommit,ledger.candidate);
		const full = row.mode==="full";
		assert.equal(row.checks,full ? 1213 : 578);
		assert.equal(row.rejections,full ? 283 : 0);
		assert.equal(row.executions,2);
		assert.deepEqual(Object.keys(row.artifacts).sort(),["@lean-bridge/runtime","nominalprimitivesubtypes"]);
		const path = row.route==="ordinary" ? "ordinary-source" : "reviewed-ir";
		const evidence = "nominal-primitive-subtype-npm-"+row.route+"-"+row.mode+"-installed";
		for(const host of hosts) for(const position of full ? ["parameter","result","field"] : ["result"])
			slices.get(host).push({shape: "subtype",path,position,evidence,voComment: ledger.nominalSubtypeNpm.voComment});
	}
	return slices;
}

/**
 * Emit every baseline identity, retaining its historical state separately from candidate evidence.
 *
 * @param doc - Inventory read from the candidate commit, never the verifier working tree.
 * @param slices - Verified owned package receipts by consumer profile.
 */
export function* candidateGapRows(doc, slices)
{
	const byCell = new Map();
	for(const o of doc.observations)
		for(const shape of o.shapes) for(const profile of o.profiles) for(const pos of o.positions)
		{
			const id = [profile,shape,o.path,pos].join("/");
			assert.ok(!byCell.has(id),"Overlapping observations: "+id);
			byCell.set(id,o);
		}
	const excluded = new Set(doc.baseline.exclusions.map(e=>e.profile+"/"+e.shape));
	for(const {id: shape,family} of doc.shapes)
		for(const {id: profile} of doc.profiles)
			for(const path of doc.paths) for(const position of doc.families[family].positions)
			{
				const id = [profile,shape,path,position].join("/");
				const o = byCell.get(id), installed = o?.stages.installedExecution;
				const prior = installed?.evidence ?? [];
				const requirement = excluded.has(profile+"/"+shape) ? "reviewed-exclusion" : family==="proof" ? "required-erasure" : "required";
				const matches = (slices.get(profile) ?? []).filter(s => requirement!=="reviewed-exclusion"
					&& s.shape===shape && (!s.position || s.position===position) && (!s.path || s.path===path)
					&& installed?.state==="passed" && o.stages.packaging?.state==="passed"
					&& prior.includes(s.evidence) && o.stages.packaging.evidence.includes(s.evidence));
				yield {
					id
					, family
					, profile
					, shape
					, path
					, position
					, requirement
					, observation: o?.id ?? null
					, installedState: installed?.state ?? "unreviewed"
					, historicalEvidence: prior
					, candidateSlices: matches.map(({evidence,voComment})=>({evidence,voComment}))
				};
			}
}
