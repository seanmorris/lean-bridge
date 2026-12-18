/** @file Independent package installs for the original two-author Wasmtime signature clients. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {runStockWitClients} from "./repaired-wit-sdk-consumer.mjs";
import {recursiveConsumerImage} from "./repaired-recursive-wit-consumer.mjs";
import {finPrograms} from "./successor-wit-fin.mjs";
import {witSpecialCaller,witSpecialOutput} from "./successor-wit-specializations.mjs";
import {witValueUploads} from "./successor-wit-specializations-replay.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Identify the WIT consumer lane for a workflow run and job.
 *
 * @param key - Name of the WIT consumer lane.
 * @param run - Hosted workflow run identifier.
 * @param job - Hosted job identifier.
 */
export function repairedWitSiteLane(key,run,job)
{
	const {lane}=witValueUploads["--"+key];assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {...lane
		, verifier: "0f2db34eb120e3cb636e8265da7fb6e30b02f757"
		, run
		, job
		, artifactProduct: workshopPackageProduct
		, tag: "repaired-sites-wit/"+key
		, title: "Repaired Wasmtime public signatures and values"
		, setup: ["Check out verifier","Check out immutable product","Select the pinned repaired Wasmtime fixture","Check pinned authors and install toolchains"]};
}
const trialPrograms=(key,r)=>key==="specialized-wit"?{original: {source: witSpecialCaller,value: {stdout: witSpecialOutput}}}:Object.fromEntries(Object.entries(r.trials[0].clients).map(([k,c])=>[k,{source: c.source,value: c.stages.installed.value}]));
const libraries=r=>Object.fromEntries(Object.entries(r.providers).map(([k,v])=>["lib/"+k,v]));
/**
 * Validate installed WIT consumers against the reported builds.
 *
 * @param key - Name of the WIT consumer lane.
 * @param rows - Recorded observations by author route.
 * @param installs - Evidence from installed consumers.
 */
export function checkWitSiteConsumers(key,rows,installs)
{
	const {suite}=witValueUploads["--"+key],names=Object.keys(trialPrograms(key,rows[0])).sort();assert.deepEqual(Object.keys(installs).sort(),names);
	for(const name of names)
	{
		const v=installs[name];assert.equal(v.suite,key+":"+name);assert.equal(v.rows.length,2);
		for(const [i,r] of rows.entries())
		{
			const actual=v.rows[i],expected=trialPrograms(key,r)[name];
			assert.deepEqual([actual.route,actual.caller,actual.archive,actual.decoy],[r.route,expected.source,r.archive.sha256,rows[1-i].archive.sha256]);
			assert.notEqual(actual.archive,actual.decoy);assert.match(actual.binary,/^[0-9a-f]{64}$/u);
			assert.deepEqual(actual.stages.map(s=>s.stage),["installed","relocated","reoccupied"]);
			for(const s of actual.stages)
			{assert.deepEqual(s.selected,libraries(r));assert.deepEqual(suite.parseOutput?suite.parseOutput(s.observed.stdout):s.observed,expected.value);}
		}
	}
}
/**
 * Reinstall the WIT site packages in an isolated directory.
 *
 * @param key - Name of the WIT consumer lane.
 * @param root - Root directory for this isolated replay.
 * @param rows - Recorded observations by author route.
 * @param read - Read a retained input by name.
 */
export async function reinstallWitSites(key,root,rows,read)
{
	const {suite}=witValueUploads["--"+key],special=key==="specialized-wit",fin=key==="fixed-fin-wit";
	const apps=await Promise.all(rows.map(r=>special?{original: read("tests/fixtures/specialization-consumers/wit-wasi.c")}:fin?finPrograms(read):suite.programs(r.route)));
	const names=Object.keys(apps[0]).sort(),installs={};
	for(const [i,r] of rows.entries())assert.deepEqual(Object.keys(apps[i]).sort(),Object.keys(trialPrograms(key,r)).sort());
	for(const id of names)
	{
		const scratch=await mkdtemp(join(tmpdir(),"wasmtime-site-client-"));try
		{
			const inputs=[];
			for(const [i,r] of rows.entries())
			{
				const app=apps[i][id],expected=trialPrograms(key,r)[id];
				assert.equal(sha256(app),expected.source);await writeFile(join(scratch,i+".c"),app,{flag: "wx"});
				await copyFile(join(root,r.route,"first/handoff",r.archive.path),join(scratch,i+".tar.gz"),constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE);
				inputs.push({name: special?"specialized":fin?"nativefin":suite.name,route: r.route,archive: r.archive.sha256,runtime: r.runtime,caller: expected.source,libraries: libraries(r),expected: expected.value,textOutput: special||Boolean(suite.parseOutput)});
			}
			installs[id]=await runStockWitClients(scratch,key+":"+id,inputs,recursiveConsumerImage);
		}finally
		{await rm(scratch,{recursive: true});}
	}
	checkWitSiteConsumers(key,rows,installs);return installs;
}
