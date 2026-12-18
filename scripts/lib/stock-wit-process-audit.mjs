/** @file Requalify complete fresh WIT installations after enforcing terminal application and worker diagnostics. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {beforeInstalledReleaseSource} from "../../tests/helpers/installed-release-source-history.mjs";
import {compareWitReinstall} from "./repaired-wit-deliveries.mjs";
import {installedWitSitePins,installedWitSitePositions} from "./repaired-wit-sites.mjs";
import {repairedWitObjectPositions} from "./repaired-wit-object-installs.mjs";

export const witProcessAuditSources={
	"scripts/lib/stock-clean-exec.mjs": "7397283f0a4451a9488ca2ef06da57b10bab361015ef6c20ac1856dd650cd52c"
	, "scripts/reinstall-wit-sdk.mjs": "e4c6351afba52fcd0f3b4dbe98f6622aa3c352b683f756aa824c4dd937616ac7"
	, "scripts/reinstall-recursive-wit-sdk.mjs": "8661f5e5b494747def0638093839963c589e74664e61a2ec96f7a22ef51623e1"
	, "scripts/lib/repaired-wit-sdk-consumer.mjs": "cad7949a9cc69a480a7566c2d92aba3e922fc9b6cda2addf5d5f1270ecffb589"
	, "scripts/lib/repaired-recursive-wit-consumer.mjs": "45d7f86d148f76f1af3cdf70eb5101ab1052dd95072a5ec8613bd127d5119bd0"
	, "scripts/check-successor-wit-upload.mjs": "5ed6dd6c348205b4211cb43f77a49fc2930789b10ec2a282956dead6d31ddc8e"
	, "scripts/check-repaired-recursive-wit-upload.mjs": "2bc1e893bc99bb029e8caf421e5b2f2bbbf8f6e811a13a4bc692f94f2cf47f82"
};
export const witProcessAuditBaselines={
	"wit-recursive-install-control.json": "76fafccddc88c2ecdbeec0c6cef7073c9ce23f5b1a4e017680579f2ea4187de7"
	, "wit-recursive-sdk.json": "aaf4322843635354744c253026e918babef21d3c4d608a74731345c2f83c84cf"
	, "wit-sdk-install-controls.json": "264e4b7160a950b0a45b8d7199280d730f8b2e4b765e14b892f4a5642abc9c21"
	, "wit-sdk.json": "7ceb7b81bed6a9f89d799006bb030eaf4b0aa5a8777d5d830349ae8846260f64"
};
const suites=["wit-callables","wit-collections","wit-compounds","wit-structured-callables","wit-recursive"];
export const witProcessAuditKeys=suites.flatMap(suite=>["control","repair"].map(mode=>suite+"-"+mode));
const evidence=name=>new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url);
/** Authenticate the original observers, but record the actual bytes used for new runs. */
export function readWitProcessAuditSources()
{
	return Object.fromEntries(Object.entries(witProcessAuditSources).map(([path,wanted])=>{
		const bytes=readFileSync(new URL("../../"+path,import.meta.url));
		assert.equal(sha256(beforeInstalledReleaseSource(path,bytes,wanted)),wanted,path);
		return [path,sha256(bytes)];
	}));
}
/** Read the exact accepted baseline without silently replacing its bytes or dropping fields. */
export function readWitProcessAuditBaselines()
{
	return Object.fromEntries(Object.entries(witProcessAuditBaselines).map(([name,wanted])=>{
		const raw=readFileSync(evidence(name)),value=JSON.parse(raw);assert.equal(sha256(raw),wanted,name);assert.equal(raw.toString(),canonicalJson(value));return [name,value];
	}));
}
/**
 * Require all ten complete new original/repaired records; this audit adds no installed matrix cases.
 *
 * @param audit - Full terminal-guarded records and their independently checked source and baseline identities.
 * @param fresh - Require the exact current workers when collecting a new report.
 */
export function checkWitProcessAudit(audit,fresh=false)
{
	assert.deepEqual(Object.keys(audit).sort(),["baselines","records","schemaVersion","scope","sources"]);
	const live=readWitProcessAuditSources();
	// Never mix file hashes from different worker revisions in one receipt.
	assert.deepEqual(audit.sources,fresh?live:witProcessAuditSources);
	assert.deepEqual([audit.schemaVersion,audit.scope,audit.baselines],[1,"strict-stock-wit-terminal-process-replays",witProcessAuditBaselines]);
	assert.deepEqual(Object.keys(audit.records).sort(),[...witProcessAuditKeys].sort());
	const before=readWitProcessAuditBaselines();
	for(const suite of suites)for(const mode of ["control","repair"])
	{
		const key=suite+"-"+mode,row=audit.records[key],control=mode==="control";
		assert.deepEqual(Object.keys(row).sort(),["receipt","sha256"]);assert.equal(row.sha256,sha256(canonicalJson(row.receipt)));
		if(suite==="wit-recursive")
		{
			assert.deepEqual(row.receipt,before[control?"wit-recursive-install-control.json":"wit-recursive-sdk.json"]);continue;
		}
		const old=before[control?"wit-sdk-install-controls.json":"wit-sdk.json"].suites[suite];
		const original=readFileSync(new URL("../../docs/evidence/successor-c601940/wit-sdk/"+suite+"-hosted.json",import.meta.url));
		compareWitReinstall(suite,original,row.receipt,control);
		if(control)
		{assert.equal(row.receipt.hosted.upload,old.upload);assert.equal(sha256(original),old.parent);assert.deepEqual(row.receipt.fresh,old.fresh);}
		else assert.deepEqual(row.receipt,old);
	}
	return audit;
}

const siteSources=[
	"check-repaired-wit-site-upload.mjs","lib/repaired-wit-site-consumers.mjs"
	, "lib/repaired-wit-sdk-consumer.mjs","reinstall-wit-sdk.mjs"
	, "lib/candidate-deployment-digest.mjs","lib/stock-clean-exec.mjs"
];
const observerDigests=paths=>Object.fromEntries(paths.map(file=>["scripts/"+file,sha256(readFileSync(new URL("../"+file,import.meta.url)))]));

/**
 * Reconcile the independent C clients for every WIT site. Use existing
 * pinned receipts as the full transcripts only on exact byte equality.
 *
 * @param input - Fresh report reader or a compact, retained audit.
 */
export async function witSiteProcessAudit(input)
{
	const collecting=typeof input==="function",seen=new Set(),reports={};
	const read=name=>readFileSync(evidence(name));
	for(const [key,{stem,control,receipt}] of Object.entries(installedWitSitePins))
	{
		const ids=await installedWitSitePositions(key,read,seen);
		for(const id of ids)seen.add(id);
		for(const [mode,pin] of [["control",control],["repair",receipt]])
		{
			const name=mode+"-"+stem;
			if(collecting)assert.equal(sha256(await input(name)),pin,name+" guarded WIT replay changed");
			reports[name]=pin;
		}
	}
	const positions=[...seen].sort();
	assert.equal(positions.length,32);
	assert.equal(Object.keys(reports).length,22);
	const record={
		scope: "stock-wit-sites-process-audit",sources: observerDigests(siteSources)
		, reports,positions: sha256(canonicalJson(positions))
	};
	if(!collecting)assert.deepEqual(input,record);
	return {record,positions};
}

const objectSources=[
	"check-successor-wit-object-upload.mjs","lib/stock-clean-exec.mjs"
	, "run-candidate-wit-exchange.mjs","run-candidate-wit-meters.mjs"
	, "lib/candidate-wit-exchange-guests.mjs","lib/successor-workshop-effects.mjs"
	, "lib/candidate-workshop-delivery-replay.mjs","lib/workshop-diagnostic.mjs"
];
/**
 * Require the independent five-package replay of each release, including
 * the original failure probes, moved clients, cancellation and host domains.
 *
 * @param input - Fresh report reader or a retained object audit.
 */
export async function witObjectProcessAudit(input)
{
	const control=readFileSync(evidence("../successor-c601940/wit-objects-hosted.json"));
	const repair=readFileSync(evidence("wit-objects.json"));
	assert.equal(sha256(repair),"9df29730eb5b22cf38060e2193940640b9db983719b169d9f13250b325a7ae0e");
	const positions=await repairedWitObjectPositions(control,repair,new Set());
	const reports={"control-objects": sha256(control),"repair-objects": sha256(repair)};
	const record={
		scope: "stock-wit-objects-process-audit"
		, sources: observerDigests(objectSources)
		, reports,positions: sha256(canonicalJson(positions))
	};
	if(typeof input==="function")
	{
		for(const [name,pin] of Object.entries(reports))
			assert.equal(sha256(await input(name)),pin,name+" guarded WIT replay changed");
	}
	else assert.deepEqual(input,record);
	return {record,positions};
}
