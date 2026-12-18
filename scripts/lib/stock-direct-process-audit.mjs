/** @file Match lifetime and failure observations to the exact clients which exercised them. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compareDirectRepair,directCallSites,repairedDirectFile} from "./successor-direct-call-sites.mjs";
import {pullsFailurePositions} from "./repaired-pulls-failure-inventory.mjs";
import {stockCorpusAudit} from "./stock-npm-corpus-audit.mjs";
import {managedCorpusAudit} from "./stock-managed-corpus-audit.mjs";
import {nativeCorpusAudit} from "./stock-native-corpus-audit.mjs";

const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));

/**
 * Check the archive, callable ownership and original caller before joining
 * a direct position to a process-checked package. No field positions count.
 *
 * @param key - Corpus supplying the direct parameter and result witnesses.
 * @param parentDigest - Repaired parent verified by the corresponding process check.
 */
export async function directProcessSites(key,parentDigest)
{
	const raw=await read("direct-callable-sites.json");
	assert.equal(sha256(raw),"d19c6ea859e9c4026a98387fb6bd52c326bbc4b39662fde2fcb6fcd4255ba4d5");
	const {cases,comparisons}=JSON.parse(raw),witness=cases[key];
	assert.equal(witness.parent,parentDigest,key+" guarded a different package");
	const parent=JSON.parse(await read(repairedDirectFile(key)));
	const previous=await read("../successor-c601940/direct-callable-sites.json");
	assert.deepEqual(compareDirectRepair(previous,key,parent,witness),comparisons[key]);
	const positions=directCallSites(key,parent,witness,true);
	assert.deepEqual(positions,witness.positions);
	return {positions,witness};
}

/**
 * Restore the guarded callers from the existing paired corpus audits. The
 * lifetime-specific TypeScript client and the failure programs are separate
 * installs and must reproduce their entire reports.
 *
 * @param input - Fresh report reader or the retained digest record.
 */
export async function directProcessAudit(input)
{
	const audits={},positions=[];
	const replay=async(name,check)=>{
		const raw=await read(name+"-corpus-process-audit.json");
		audits[name]=sha256(raw);
		return check(JSON.parse(raw));
	};
	const npm=await replay("npm",stockCorpusAudit);
	const {record: managed}=await replay("managed",managedCorpusAudit);
	const {record: native}=await replay("native",nativeCorpusAudit);
	const {witness}=await directProcessSites("npm-corpus",npm.repaired.parent);
	positions.push(...witness.positions);
	for(const family of ["jvm","nuget","pypi","rubygems"])
	{
		const parent=managed.reports[family+"-repaired"]?.parent??native.reports[family].repaired;
		positions.push(...(await directProcessSites(family+"-corpus",parent)).positions);
	}
	const failures=await read("pulls-failures.json");
	assert.equal(sha256(failures),"51135059e00eec7183d5929dc6eae72dad7b4fb8ac27476aee842aca1ec1aab8");
	const sync=JSON.parse(await read("npm-sync-gaps.json")),report=JSON.parse(failures);
	const ids=pullsFailurePositions(sync.suites.Pulls,report);
	assert.deepEqual(ids,report.positions);
	positions.push(...ids);
	assert.equal(new Set(positions).size,60);
	const reports={"npm-corpus.json": sha256(canonicalJson(witness)),"pulls-failures.json": sha256(failures)};
	const record={audits,reports,positions: sha256(canonicalJson(positions.sort()))};
	if(typeof input==="function")
	{
		for(const [name,digest] of Object.entries(reports))
			assert.equal(sha256(await input(name)),digest,name+" changed");
	}
	else assert.deepEqual(input,record);
	return {record,positions};
}
