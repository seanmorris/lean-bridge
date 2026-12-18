/** @file Authenticate both independent builds against producer logs and re-open the actual package bytes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate,checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {stationArchive} from "./candidate-station-field-archives.mjs";
import {stationHash as hash,stationLanes} from "./candidate-station-fields.mjs";
const passes=["first","second"],routes=["ordinary","reviewed"],lanes=["php","ruby"];
export const stationOrigin={run: 48406038811,job: 148668442481};
/**
 * Check the Station build and deployment sequence.
 *
 * @param events - Ordered events from the hosted job.
 */
export function checkStationOrder(events)
{
	const series={},comparison={},order=[];
	const digest=prefix=>{const lines=events.filter(l=>l.startsWith(prefix));assert.equal(lines.length,1,prefix);
		const h=lines[0].slice(prefix.length);assert.match(h,/^[a-f0-9]{64}$/u);order.push(lines[0]);return h;};
	for(const lane of lanes)
	{
		series[lane]={};
		for(const pass of passes)
		{
			order.push(lane+" station fields "+pass+" started");
			series[lane][pass]=Object.fromEntries(routes.map(r=>[r,digest(lane+"/"+pass+"/"+r+" verified ")]));
		}
		assert.deepEqual(series[lane].first,series[lane].second);
		comparison[lane]=digest("Verified installed "+lane+" station fields ");
	}
	assert.deepEqual(events.filter(l=>order.includes(l)),order);return {series,comparison};
}
export const stationSpec={
	verifier: "76892e19adde38efb3648bbd0b743d9dbb683470"
	, workflow: "candidate-station-fields.yml"
	, tag: "ci/vo1224-station-fields/"
	, title: "Install and relocate Station.Panel on native PHP and Ruby"
	, groups: lanes
	, checkOrder: checkStationOrder
	, steps: [
		"Check out verifier and independent callers"
		, "Check out the immutable producer without historical evidence"
		, "Verify inputs before installing downstream tools"
		, "Install the pinned Lean and native consumer tools"
		, "Run both clean producers and their source-free consumers"
		, ...lanes.map(l=>"Retain "+l+" original handoffs and installation records")]
	, uploads: Object.fromEntries(lanes.map(l=>[l,["station-fields-"+l+"-"+corpusCandidate+"-",256]]))
};
/**
 * Compare original CLI reports, TAP, route receipts and the hosted hashes. Never use an installer's claimed hash as an archive digest.
 *
 * @param root - Root directory for this isolated replay.
 * @param lane - Target-specific installation and verification settings.
 * @param inputs - Pinned source files and tool inputs.
 * @param origin - Verified producer and upload identities.
 * @param ruby - Ruby executable for this trial.
 */
export async function openStationOriginals(root,lane,inputs,origin,ruby)
{
	const s=stationLanes[lane],control=join(root,"control"),cmp=await readTrialJson(join(control,"comparison.json"));
	await assertTrialNames(root,["control",...passes]);await assertTrialNames(control,["comparison.json",...passes]);
	assert.deepEqual([cmp.candidate,cmp.verifier,cmp.lane,cmp.inputs,hash(cmp)],[corpusCandidate,stationSpec.verifier,lane,inputs,origin.comparison[lane]]);
	assert.deepEqual(Object.keys(cmp.tools).sort(),["composer","php","phpVersion","ruby","rubyVersion"]);for(const tool of ["php","ruby","composer"])assert.match(cmp.tools[tool],/^[a-f0-9]{64}$/u);
	assert.match(cmp.tools.phpVersion,/^8\.3\./u);assert.match(cmp.tools.rubyVersion,/^ruby 3\.3\.12 /u);
	assert.deepEqual(cmp.trials.map(t=>t.pass),passes);const all={};
	for(const [i,pass] of passes.entries())
	{
		const ctl=join(control,pass),base=join(root,pass),t=cmp.trials[i],opened={};
		await assertTrialNames(base,routes);await assertTrialNames(ctl,["run.tap",...routes.flatMap(r=>[r+".execution.json",r+".package-set.json"])]);
		const tap=await readFile(join(ctl,"run.tap"));checkCorpusTap(tap.toString(),s.test);assert.equal(sha256(tap),t.tap);
		assert.deepEqual(Object.keys(t.routes).sort(),routes);
		for(const route of routes)
		{
			const d=join(base,route);await assertTrialNames(d,["handoff","installed.json","binding-ir.json","host-export-evidence.json",...route==="reviewed"?["public.binding-ir.json"]:[]]);
			const {facts,files}=await stationArchive(lane,d,route,inputs,ruby);
			const w=await readTrialJson(join(d,"installed.json")),r=await readTrialJson(join(ctl,route+".execution.json"));
			const client=inputs.clients[s.host].sha256;
			assert.deepEqual(w,{
				client
				, route
				, first: s.output
				, second: s.output
				, facts
				, interpreter: cmp.tools[lane]
				, installedFiles: hash(files)
				, sourceRemoved: true,producerRemoved: true,previousInstallAbsent: true});
			assert.deepEqual(r,{
				route
				, packageSetSha256: facts.receipt
				, reviewedSourceSha256: facts.review
				, consumerSha256: client
				,
				...lane==="php"?{runs: [{version: cmp.tools.phpVersion,observed: s.output}]}:{rubyVersion: cmp.tools.rubyVersion,observed: s.output}});
			assert.deepEqual(await readFile(join(ctl,route+".package-set.json")),await readFile(join(d,"handoff/package-set-receipt.json")));
			const record={install: hash(w),receipt: facts.receipt,archive: facts.archive.sha256,report: hash(r)};
			assert.deepEqual(t.routes[route],record);assert.equal(origin.builds[lane][pass][route],hash(record));
			opened[route]={files,facts};
		}
		assert.notEqual(opened.ordinary.facts.receipt,opened.reviewed.facts.receipt);all[pass]=opened;
	}
	assert.deepEqual(all.first,all.second);return {comparison: hash(cmp),tools: cmp.tools,originals: cmp.trials,opened: all.second};
}
