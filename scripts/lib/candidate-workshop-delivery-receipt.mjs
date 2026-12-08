/** @file Inspect the case-specific observations in the hosted Workshop consumer receipt. */
import assert from "node:assert/strict";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const deliveryName="workshop-delivery",deliveryOrigin={verifier: "36909d87ceb8379bac6467c6a3a07fae2918f28d",run: 48133025900,job: 147713990886};
export const deliveryHostedReport="b783b0aa2606e566254db790812f1343dea75398c4a4db1aa902ac1544c29d15";
export const deliveryUpload={id: 16200354398,bytes: 1717,digest: "sha256:3a3033b681c10cd2481d616c7c402a7e3de0812a1c5c31b9eb747706444b1793"};
export const workshopParent="53931fff5a67aa4f3ed64e259a2fdf96add833e14976444fa05bc03bc6da8fe8";
const result={turnWhilePending: true,reason: "operation-cancelled",cancelledSettlements: 1,lateInspections: 0,recovered: 42,completedCancel: false};
export const deliverySources={"client.mjs": "68d800728c34af9bebdc1c623f31f7aad799e2c7847ea25af4ef64adf8fa46b6","node.mjs": "c22d1cfe4463473cc2607577727f82f26f32adaf1b44045628f93ba585132ab6","observe.d.mts": "3e0260658e4cf450abed500303c93ecd02f778ba08cc1661858bd054b75f5b54","observe.mjs": "1c88cabedef6b4dccc4d8350adeb650951a96bc882ba7e68fef6423d02cda17a","react.mjs": "c87c7cb6971af3a7bf51771d403967c0b3d8af0b41c83ab679ff569be79ec3d2","typed.mts": "4fdff5a81ba182ddf465fb202ee2479c4b9358972081c3151f00c162782a9cb2","worker.mjs": "e0aa54b8b9c19459c2a26c530658abd633fbe0c854447d1a870f4ec0bd3df045"};
/**
 * Bind each row to the actual linked binaries and verify every native and browser observation.
 *
 * @param report - Actual original hosted report, never a node-only summary.
 * @param parent - Earlier accepted, authenticated, twice-built Workshop package evidence.
 * @param local - Separate offline Node/TS executions before and after relocation.
 */
export function checkWorkshopDelivery(report,parent,local)
{
	assert.equal(sha256(canonicalJson(parent)),workshopParent);
	assert.deepEqual([report.schemaVersion,report.scope,report.candidate,report.verifier,report.parent],[1,"installed-workshop-task-delivery",corpusCandidate,deliveryOrigin.verifier,workshopParent]);
	assert.deepEqual([local.schemaVersion,local.scope,local.candidate,local.parent],[1,"workshop-task-node-only",corpusCandidate,workshopParent]);
	assert.deepEqual(report.sources,deliverySources);assert.deepEqual(local.sources,deliverySources);
	for(const v of [report,local])
	{
		assert.deepEqual(v.rows.map(r=>r.route),["ordinary","reviewed"]);assert.match(v.node,/^v22\.\d+\.\d+$/u);
		assert.deepEqual([v.typescript,v.compiler],[parent.toolchain.typescript,parent.toolchain.compiler]);
	}
	for(const [i,row] of report.rows.entries())
	{
		const q=parent.rows[i],loc=local.rows[i],{runs,emitted}=row;
		for(const k of ["route","sourceTree","component","runtime","receipt"]) assert.deepEqual([row[k],loc[k]],[q[k],q[k]]);
		assert.deepEqual(runs,[false,true].map(relocated=>({relocated,node: result,typescript: result})));assert.deepEqual(loc.runs,runs);
		assert.match(emitted,/^[a-f0-9]{64}$/u);assert.equal(loc.emitted,emitted);assert.notEqual(emitted,report.sources["typed.mts"]);
		assert.deepEqual(row.deployed,[q.core,q.main].sort());assert.deepEqual(row.frameworkVersions,{react: "19.2.8","react-dom": "19.2.8",scheduler: "0.27.0"});
		assert.deepEqual(Object.keys(row.engines).sort(),["chromium","firefox","webkit"]);
		for(const [engine,observation] of Object.entries(row.engines))
		{
			assert.equal(observation.version,q.engines[engine].version);
			assert.deepEqual(observation.observations,{page: result,react: result,worker: result,unmount: {requested: true,updates: 0,reason: "operation-cancelled"}});
		}
	}
}
