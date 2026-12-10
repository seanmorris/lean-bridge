/** @file Relate historical file drift to current installed coverage without treating either as a replacement for the other. */
import assert from "node:assert/strict";
import {checkRecordFiles} from "./candidate-inventory-record-files.mjs";

const reasons=["missingInstalledReceipt","compilerRefusal","missingDefaultRelocationWitness","unreviewedSystemWitness"];
const counts=()=>Object.fromEntries(["noOpenCellReason",...reasons].map(k=>[k,0]));
const distinct=xs=>[...new Set(xs)].sort();
const pair=(revision,path)=>revision+":"+path;

/**
 * Cross-check every changed file reference against its actual evidence record.
 * A single historical path can resolve to several different Git blobs at its cited revisions.
 *
 * @param doc - Candidate inventory, including original evidence records (not projected current matrix rows).
 * @param drift - Authenticated live-path diagnostic with the hashes found at the cited Git revisions.
 */
function indexedCitations(doc,drift)
{
	const records=new Map(),files=new Map(),references=new Map();
	for(const blob of drift.mismatches)
	{
		assert.notEqual(blob.actual,blob.expected);
		for(const path of blob.paths)
		{
			assert.ok(!files.has(path));
			files.set(path,{path,expected: blob.expected,candidate: blob.actual,producerHashes: new Set(),records: new Set(),refs: 0,absent: 0});
		}
		for(const c of blob.citations)
		{
			const revision=c.ref.slice(0,40),path=c.ref.slice(41),f=files.get(path);
			assert.match(revision,/^[a-f0-9]{40}$/u);assert.equal(c.ref,pair(revision,path));
			assert.ok(blob.paths.includes(path)&&!references.has(c.ref)&&c.records.length);
			assert.equal(new Set(c.records).size,c.records.length);
			if(c.producer==="missing")
			{assert.equal(c.actual,undefined);f.absent++;}
			else
			{
				assert.match(c.actual,/^[a-f0-9]{64}$/u);assert.equal(c.producer,c.actual===f.expected?"match":"mismatch");
				f.producerHashes.add(c.actual);
			}
			f.refs++;references.set(c.ref,{citation: c,pending: new Set(c.records)});
		}
	}
	for(const record of doc.evidence)
	{
		const problems=[];
		for(const {path,sha256} of record.files)
		{
			const f=files.get(path);if(!f)continue;
			assert.equal(sha256,f.expected,path);
			const ref=references.get(pair(record.revision,path));assert.ok(ref?.pending.delete(record.id),"Unaccounted reference: "+record.id+" "+path);
			const c=ref.citation;f.records.add(record.id);
			problems.push({path,expected: f.expected,atCandidate: f.candidate,atProducer: c.actual??null,producerStatus: c.producer});
		}
		if(problems.length)
		{
			assert.ok(!records.has(record.id));records.set(record.id,{id: record.id,revision: record.revision,kind: record.kind,problems,stages: {},installedClaims: []});
		}
	}
	for(const [ref,v] of references)assert.equal(v.pending.size,0,ref);
	for(const v of files.values())assert.ok(v.refs&&v.records.size,v.path);
	return {records,files,references};
}

/**
 * Only installedExecution:passed is an installed historical claim. Current status is read
 * from the full release preflight, including independent default-deployment requirements.
 *
 * @param doc - Unchanged pinned inventory.
 * @param drift - Original source audit, already digest-authenticated by the calling verifier.
 * @param rows - Full, validated matrix input, not a host filter.
 * @param verdict - Preflight on these very rows.
 * @param recordId - Optional historical record whose exact references and current positions should be shown.
 */
export function inventoryImpact(doc,drift,rows,verdict,recordId)
{
	assert.equal(drift.candidate,verdict.candidate);
	const {records,files,references}=indexedCitations(doc,drift);
	assert.equal(rows.filter(r=>r.requirement!=="reviewed-exclusion").length,verdict.required);
	const open=new Map();
	for(const k of reasons)for(const id of verdict.cells[k])
	{
		assert.ok(!open.has(id));open.set(id,k);
	}
	assert.equal(open.size,verdict.unresolved);
	const seen=new Set(),installed=counts(),byProfile={},mixed=counts(),allAffected=counts();
	const observations=new Map(doc.observations.map(o=>[o.id,o]));assert.equal(observations.size,doc.observations.length);
	for(const o of doc.observations)for(const [stage,claim] of Object.entries(o.stages))
		for(const id of new Set(claim.evidence))
		{
			const rec=records.get(id);if(rec)rec.stages[stage]=(rec.stages[stage]??0)+1;
		}
	for(const row of rows)
	{
		assert.ok(!seen.has(row.id));seen.add(row.id);
		const claim=observations.get(row.observation)?.stages.installedExecution;
		assert.deepEqual([row.installedState,row.historicalEvidence],[claim?.state??"unreviewed",claim?.evidence??[]]);
		if(row.requirement==="reviewed-exclusion"||row.installedState!=="passed")continue;
		const ids=distinct(row.historicalEvidence),affected=ids.filter(id=>records.has(id));if(!affected.length)continue;
		const reason=open.get(row.id)??"noOpenCellReason";
		installed[reason]++;(byProfile[row.profile]??=counts())[reason]++;
		(affected.length===ids.length?allAffected:mixed)[reason]++;
		const current=distinct(row.candidateSlices.flatMap(s=>s.alsoEvidence?[s.evidence,s.alsoEvidence]:[s.evidence]));
		assert.equal(current.length>0,!["missingInstalledReceipt","compilerRefusal"].includes(reason),row.id);
		for(const id of affected)records.get(id).installedClaims.push({id: row.id,currentStatus: reason,currentReceipts: current});
	}
	for(const id of open.keys())assert.ok(seen.has(id),id);
	if(recordId!==undefined)
	{
		assert.ok(records.has(recordId),"Not a drift-affected evidence record: "+recordId);
		return {candidate: verdict.candidate,scope: "historical-record-impact-no-credit",record: records.get(recordId)};
	}
	const conflicted=[...files.values()].filter(f=>f.producerHashes.size>1);
	const evidence=[...records.values()],refs=[...references.values()].map(v=>v.citation);
	const linked=evidence.filter(e=>e.installedClaims.length);
	const byProducer=Object.fromEntries(["match","mismatch","missing"].map(k=>[k,refs.filter(c=>c.producer===k).length]));
	const priorities=linked.map(e=>({id: e.id,openPositions: e.installedClaims.filter(c=>c.currentStatus!=="noOpenCellReason").length}))
		.filter(e=>e.openPositions).sort((a,b)=>b.openPositions-a.openPositions||a.id.localeCompare(b.id));
	return {
		candidate: verdict.candidate
		, scope: "historical-citation-impact-no-credit"
		, candidateUnresolved: verdict.unresolved
		, mismatchingPaths: files.size
		, citedRevisionPaths: byProducer
		, multipleProducerVersions: conflicted.length
		, producerVersionExamples: conflicted.sort((a,b)=>b.records.size-a.records.size||a.path.localeCompare(b.path)).slice(0,8)
			.map(f=>({path: f.path,records: f.records.size,citedRevisions: f.refs,distinctPresentDigests: f.producerHashes.size,absentAtRevision: f.absent}))
		, affectedRecords: records.size
		, recordsWithHistoricalInstalledPass: linked.length
		, recordsWithoutHistoricalInstalledPass: records.size-linked.length
		, recordsWhoseChangedFilesMatchAtProducer: evidence.filter(e=>e.problems.every(p=>p.producerStatus==="match")).map(e=>e.id).sort()
		, uniqueHistoricalInstalledPositions: Object.values(installed).reduce((a,b)=>a+b,0)
		, installedPositions: installed
		, onlyAffectedHistoricalRecords: allAffected
		, alsoHasOtherHistoricalRecord: mixed
		, byProfile
		, affectedRecordsWithOpenPositions: priorities.length
		, firstRecordsByOpenPositions: priorities.slice(0,12)
	};
}

/**
 * Check whether replacing every current file reference with the historical record's
 * one producer revision would actually work. A successful byte check is not proof
 * of an execution. Share one 32 MiB read budget across the surviving records.
 *
 * @param impact - Global inventory impact, not a record drilldown.
 * @param doc - Exact inventory whose records generated that report.
 * @param git - Reader for immutable Git blobs.
 */
export function producerRepointCheck(impact,doc,git)
{
	const ids=impact.recordsWhoseChangedFilesMatchAtProducer;
	assert.equal(new Set(ids).size,ids.length);assert.ok(impact.affectedRecords>=ids.length);
	let remaining=32*1024*1024;const candidates=[];
	for(const id of ids)
	{
		const record=doc.evidence.find(r=>r.id===id);assert.ok(record,id);
		const check=checkRecordFiles(record,impact.candidate,git,remaining);remaining-=check.bytesHashed;
		const outcome=check.status==="not-read-budget"?"unverified":check.atProducer.match===check.paths?"all-pins-match":"contradicted";
		candidates.push({id,outcome,paths: check.paths,bytesHashed: check.bytesHashed,...check.status==="compared"?{atProducer: check.atProducer,atCandidate: check.atCandidate}:{}});
	}
	const ruledOutFromChangedFiles=impact.affectedRecords-ids.length;
	const count=k=>candidates.filter(c=>c.outcome===k).length;
	return {ruledOutFromChangedFiles,candidates,contradicted: ruledOutFromChangedFiles+count("contradicted"),allPinsMatch: count("all-pins-match"),unverified: count("unverified")};
}
