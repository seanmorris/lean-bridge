/** @file Check a stock CPAN application's observed installations against both independent author builds. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {primaryRoutes,workerRoutes} from "./candidate-perl-worker-replay.mjs";
import {checkPerlWorkerOutput,workerPerlFiles} from "./candidate-perl-worker-contract.mjs";
import {requestedWorkers,workerDistAuthor,workerMirrorUpstream} from "./repaired-cpan-worker-mirror.mjs";
const hash=o=>sha256(canonicalJson(o)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
export const cpanWorkerConsumerImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Identify the worker application that belongs to the selected producer.
 *
 * @param producer - Verified producer receipt.
 */
export function workerConsumerSource(producer)
{
	const {candidate: product,hosted: {run,job,uploads},inputs,packages: roles}=producer;
	const files={"runtime.tar.gz": roles.ordinary.packs.runtime.archive,...Object.fromEntries(workerRoutes.map(r=>[r+".tar.gz",roles[r].packs.component.archive]))};
	const clients=Object.fromEntries(workerPerlFiles.map(f=>[f,inputs["tests/fixtures/perl-host-workers/"+f]]));
	return {product,hosted: {run,job,uploads},roles,files,clients};
}
/**
 * Check the installed worker run against its ABI, mode and route.
 *
 * @param producer - Verified producer receipt.
 * @param row - Recorded observations for one author route.
 * @param config - Original author and consumer configuration.
 * @param mode - Install or application mode under test.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkStockWorkerRow(producer,row,config,mode,route)
{
	const {interpreter,feed,traces,cold,relocated}=row,source=workerConsumerSource(producer),rt=producer.packages[route].packs.runtime;
	assert.deepEqual([row.configuration,row.mode,row.route,row.image,row.sourcePin,interpreter.configuration],[config,mode,route,cpanWorkerConsumerImage,hash(source),config]);
	assertCheckedRecordPerlIdentity(config,interpreter.identity);hex(interpreter.executableSha256);hex(row.files);
	assert.deepEqual(row.frontend,{"/usr/bin/cpanm": "7d0e65169f38591e6c71b57a55c64dc98a60c72500f4faeec84988b7ffe2aec0","/usr/share/perl5/App/cpanminus/script.pm": "280e898bba947ae792834624ff719e91a22dcef6fde08c98a7e4a4f0f5c18c88"});
	const packs={Runtime: rt,Workshop: producer.packages[route].packs.component,Peer: producer.packages.peer.packs.component};
	const expectedFeed=Object.fromEntries(Object.entries(workerMirrorUpstream).map(([d,h])=>[d,{path: workerDistAuthor(d)+"/"+d+".tar.gz",sha256: h}]));
	for(const [name,p] of Object.entries(packs))
	{
		const dist=p.name+"-"+p.version;expectedFeed[dist]={path: "L/LB/LBRIDGE/"+dist+".tar.gz",sha256: p.archive};
		const m="LeanBridge::"+name,v=traces[m];assert.deepEqual([v.operation,v.archive],[mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only",p.archive]);
		for(const k of ["receipt","trace","xs"])hex(v[k]);
		for(const pass of ["first","second"])
		{
			const hosted=producer.installs.find(x=>x.loc===[pass,route,config,mode].join("/"));assert.ok(hosted);assert.equal(hosted.observation,hash(cold.result));
			if(mode==="prebuilt-only")assert.deepEqual(v,hosted.evidence[name]);
			else assert.deepEqual([v.archive,v.operation],[hosted.evidence[name].archive,hosted.evidence[name].operation]);
		}
	}
	assert.deepEqual(Object.keys(traces).sort(),Object.keys(packs).map(n=>"LeanBridge::"+n).sort());assert.deepEqual(feed,expectedFeed);
	const installed=Object.keys(feed).sort(),lines=installed.flatMap(d=>["Fetching file://<offline-mirror>/authors/id/"+feed[d].path+" ... OK","Successfully installed "+d]).sort();
	assert.deepEqual(row.resolution,{requested: requestedWorkers,installed,output: hash(lines)});
	// Pins the exact module/version index, including every real distribution's META provides.
	assert.equal(row.index,"a6b66b264c06164f98592cfc279afd7f8d01f734ddcfb0d9d57f66eae84e3f0c");
	assert.deepEqual(cold,relocated);assert.deepEqual(cold.result,producer.observation);checkPerlWorkerOutput(cold.result);
	const names=Object.keys(packs).map(k=>"LeanBridge/"+k+".pm");const scheduler=producer.tools[config].modules;
	assert.deepEqual(Object.keys(cold.modules).sort(),[...names,...Object.keys(scheduler)].sort());for(const n of names)hex(cold.modules[n]);
	for(const [k,v] of Object.entries(scheduler))assert.equal(cold.modules[k],v);
}
export const stockWorkerCombinations=perlProofConfigs.flatMap(c=>perlProofModes.flatMap(m=>primaryRoutes.map(r=>[c,m,r])));
/**
 * Verify the full cross-product of worker installations.
 *
 * @param producer - Verified producer receipt.
 * @param rows - Recorded observations by author route.
 */
export function checkStockWorkerMatrix(producer,rows)
{
	assert.equal(rows.length,stockWorkerCombinations.length);
	const interpreters=new Map(),seen=new Set();
	for(const [i,row] of rows.entries())
	{
		const [cfg,mode,route]=stockWorkerCombinations[i];checkStockWorkerRow(producer,row,cfg,mode,route);
		if(interpreters.has(cfg))assert.deepEqual(interpreters.get(cfg),row.interpreter);else interpreters.set(cfg,row.interpreter);
		const k=[row.configuration,row.mode,row.route].join("/");assert.ok(!seen.has(k));seen.add(k);
	}
	assert.equal(new Set([...interpreters.values()].map(v=>v.executableSha256)).size,4);
}
