/** @file Require all three archive identities and both relocated application observations on each ABI and mode. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkPerlWorkerOutput} from "./candidate-perl-worker-contract.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkPerlWorkerBuilds} from "./repaired-perl-worker-builds.mjs";

export const perlWorkerLane={
	tag: "perl-workers"
	, run: 48318305631
	, job: 148353640931
	, verifier: "7d396075ce52cf688720bf727db94e5895bba008"
	, workflow: "candidate-perl-workers.yml"
	, title: "Install CPAN worker packages on four Perl ABIs"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check immutable inputs and install pinned Lean","Restore the four CPAN interpreters at their original absolute prefix","Verify or build four version and threading combinations"]
	, execution: "Run both clean builds and the installed Perl worker callers"};
export const workerRoutes=["ordinary","peer","reviewed"],primaryRoutes=["ordinary","reviewed"];
/**
 * Resolve the repaired Perl worker job and its verification inputs.
 *
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 */
export function repairedPerlWorkerLane(run,job)
{
	assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {...perlWorkerLane,tag: "repaired-perl-workers",artifactStem: "perl-workers",artifactProduct: workshopPackageProduct,verifier: "99fb565b82f2ab2cd096cf3594d81b234c14f1df",run,job};
}
const hash=x=>sha256(canonicalJson(x)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),keys=(x,expected)=>assert.deepEqual(Object.keys(x).sort(),[...expected].sort());
/**
 * Match the worker application report to the producer log.
 *
 * @param c - Recorded application or producer evidence.
 * @param inputs - Pinned source files and tool inputs.
 * @param events - Ordered events from the hosted job.
 * @param lane - Target-specific installation and verification settings.
 */
export function checkPerlWorkerReport(c,inputs,events,lane=perlWorkerLane)
{
	const repair=lane.tag==="repaired-perl-workers";
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,repair?workshopPackageProduct:corpusCandidate,lane.verifier,inputs]);
	if(repair)checkPerlWorkerBuilds(c.captures,c.trials);
	assert.equal(hash(c.dependencies),"3e04805a43db0ef7b7aa57ec85e1057e84face379a990b578d7068010a2a4ffa");
	const mods={};for(const [name,paths] of [["Future-0.54",["Future.pm"]],["IO-Async-0.805",["IO/Async/Loop.pm","IO/Async/Loop/Poll.pm"]],["Struct-Dumb-0.14",["Struct/Dumb.pm"]]])for(const path of paths)mods[path]=c.dependencies[name].files[path];
	keys(c.tools,perlProofConfigs);for(const tool of Object.values(c.tools))
	{hex(tool.binary);assert.deepEqual(tool.modules,mods);}assert.equal(new Set(Object.values(c.tools).map(v=>v.binary)).size,4);
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].facts,c.trials[1].facts);
	const order=[],locations=[],matrix=perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[c,m]));
	for(const t of c.trials)
	{
		keys(t.facts,workerRoutes);keys(t.installs,primaryRoutes);order.push("Starting "+t.pass+" clean CPAN worker packages and all four interpreter configurations");
		assert.equal(new Set(workerRoutes.map(r=>t.facts[r].receipt)).size,3);assert.equal(new Set(workerRoutes.map(r=>t.facts[r].packs.component.archive)).size,3);
		assert.equal(t.facts.reviewed.review,t.facts.ordinary.review);assert.notEqual(t.facts.peer.review,t.facts.ordinary.review);
		for(const route of workerRoutes)
		{
			const f=t.facts[route];assert.deepEqual(f.packs.runtime,t.facts.ordinary.packs.runtime);assert.deepEqual(f.ledger,t.facts.ordinary.ledger);
			order.push(t.pass+"/"+route+" verified CPAN worker release "+hash(f));
		}
		for(const route of primaryRoutes)
		{
			const rows=t.installs[route];assert.deepEqual(rows.map(x=>[x.configuration,x.mode]),matrix);
			for(const row of rows)
			{
				const {configuration,mode,interpreter,cold,relocated}=row,loc=[t.pass,route,configuration,mode].join("/");
				assert.equal(interpreter.configuration,configuration);assertCheckedRecordPerlIdentity(configuration,interpreter.identity);
				assert.equal(interpreter.executableSha256,c.tools[configuration].binary);checkPerlWorkerOutput(cold);assert.deepEqual(cold,relocated);
				keys(row.evidence,["Runtime","Workshop","Peer"]);hex(row.files);
				for(const [k,pack] of [["Runtime",t.facts[route].packs.runtime],["Workshop",t.facts[route].packs.component],["Peer",t.facts.peer.packs.component]])
				{
					const e=row.evidence[k];assert.deepEqual([e.archive,e.operation],[pack.archive,mode==="build-xs"?"generated-xs-only":"prebuilt-xs"]);for(const id of [e.receipt,e.trace,e.xs])hex(id);
				}
				locations.push({loc,row,pass: t.pass,route});order.push(loc+" CPAN worker callers passed before and after relocation "+hash(row));
			}
		}
	}
	if(repair)assert.deepEqual(events.filter(l=>/^CPAN worker (first|second) compiler calls /u.test(l)),c.captures.map(p=>"CPAN worker "+p.pass+" compiler calls "+hash(p.builds)));
	const comparison=hash(c);order.push("Verified all CPAN worker installations "+comparison);
	assert.deepEqual(events.filter(l=>/^Starting (?:first|second) clean CPAN worker|^(?:first|second)\/(?:ordinary|peer|reviewed) verified CPAN worker release |^(?:first|second)\/(?:ordinary|reviewed)\/5\.(?:36|38)\.[23]-(?:threaded|unthreaded)\/(?:prebuilt-only|build-xs) CPAN worker callers passed |^Verified all CPAN worker installations /u.test(l)),order);
	assert.equal(locations.length,32);return {locations,comparison};
}
/**
 * Check runtime file traces against module manifests and loader paths.
 *
 * @param row - Recorded observations for one author route.
 * @param traces - Recorded module loading traces.
 * @param files - Files supplied to the downstream application.
 * @param manifests - Package manifests for the installed modules.
 * @param loaders - Native module loaders for this trial.
 */
export function checkWorkerTraceFiles(row,traces,files,manifests,loaders)
{
	assert.equal(hash(files),row.files);keys(traces,["Runtime","Workshop","Peer"]);
	for(const [role,{installation,trace}] of Object.entries(traces))
	{
		const p=row.evidence[role];assert.deepEqual([hash(installation),hash(trace),installation.outputSha256],[p.receipt,p.trace,p.xs]);
		checkProofPerlTrace({manifest: manifests[role],installation,trace,files,identity: row.interpreter.identity,mode: row.mode,workerLoader: role==="Runtime"?undefined:loaders[role]});
	}
}
