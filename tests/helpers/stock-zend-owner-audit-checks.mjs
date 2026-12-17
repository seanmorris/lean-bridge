/** @file Reject tampered ownership observations even when their relocation digest agrees. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reconcileZendOwnerRecord} from "../../scripts/lib/stock-zend-owner-metadata.mjs";

/**
 * Recreate one installer input from its retained Composer responses.
 * Use its independently recorded digest to check the reconstruction.
 *
 * @param report - Fresh control for the ordinary result-only route.
 */
export async function checkOwnerMutations(report)
{
	const name="control/ordinary-result-only.json";
	const path="../../docs/evidence/package-repair-f3376a0/zend-owner-stock-ordinary-result-only.json.gz";
	const {record}=JSON.parse(gunzipSync(await readFile(new URL(path,import.meta.url))));
	const raw=canonicalJson(record),{stages}=record.app,files=new Map();
	for(const [kind,field] of [["primary","browser"],["pair","peerBrowser"]])
	{
		const metadata=report.metadata[kind],inventory={};
		for(const [path,text] of Object.entries(metadata))
			inventory[path]={bytes: Buffer.byteLength(text),sha256: sha256(text)};
		for(const {requests} of stages.installed[field].flat())
			for(const req of requests)
				if(Object.hasOwn(inventory,req.path))Object.assign(req,inventory[req.path]);
		files.set(name+"."+kind+".metadata",canonicalJson({metadata,files: inventory}));
	}
	stages.relocated=sha256(canonicalJson(stages.installed));
	assert.equal(sha256(canonicalJson(record)),report.observed);
	const templates=new Map();
	const load=file=>file===name?canonicalJson(record):files.get(file);
	assert.deepEqual(await reconcileZendOwnerRecord(name,raw,load,templates),report);
	for(const mutate of [
		s=>s.browser[1][0].requests.pop()
		, s=>{s.peerBrowser[0][0].requests[0].sha256="1".repeat(64);}
		, s=>s.node.pop()
		, s=>s.peerNode.pop()
	]) {
		const other=structuredClone(record),app=other.app.stages;
		mutate(app.installed);
		app.relocated=sha256(canonicalJson(app.installed));
		const changed=file=>file===name?canonicalJson(other):files.get(file);
		await assert.rejects(reconcileZendOwnerRecord(name,raw,changed,templates),/changed/u);
	}
	const installed="vendor/composer/installed.json";
	const drift=structuredClone(report),packages=JSON.parse(drift.metadata.pair[installed]);
	const primary=packages.packages.find(p=>p.extra?.["lean-bridge"].namespace==="LeanOwnedCheckedRecords");
	primary.extra["lean-bridge"].componentIdentity="0".repeat(64);
	drift.metadata.pair[installed]=JSON.stringify(packages);
	await assert.rejects(reconcileZendOwnerRecord(name,raw,{reports: {[name]: drift}},templates),/Changed shared package/u);
	const peerDrift=structuredClone(report),pairMetadata=peerDrift.metadata.pair;
	const pairPackages=JSON.parse(pairMetadata[installed]);
	const peer=pairPackages.packages.find(p=>p.extra?.["lean-bridge"].namespace==="LeanOwnedCheckedRecordsPeer");
	peer.extra["lean-bridge"].componentIdentity="0".repeat(64);
	pairMetadata[installed]=JSON.stringify(pairPackages);
	await assert.rejects(reconcileZendOwnerRecord(name,raw,{reports: {[name]: peerDrift}},templates),/Changed browser manifest/u);
	for(const [alter,actual] of [
		[p=>{p.autoload.files[0]="src/Other.php";},{files: ["src/Other.php"]}]
		, [p=>{p.extra["lean-bridge"].runtimeIdentity="0".repeat(64);},"0".repeat(64)]
		, [
			p=>{p.extra["lean-bridge"].npm.name="another-component";}
			, {name: "another-component",version: "1.0.0"}
		]
	]) {
		const other=structuredClone(report),pair=other.metadata.pair;
		const list=JSON.parse(pair[installed]);
		alter(list.packages.find(p=>p.extra?.["lean-bridge"].namespace==="LeanOwnedCheckedRecordsPeer"));
		pair[installed]=JSON.stringify(list);
		const receipt={reports: {[name]: other}};
		// Require the field check itself to fail before the final digest comparison.
		await assert.rejects(reconcileZendOwnerRecord(name,raw,receipt,templates),error=>{
			assert.deepEqual(error.actual,actual);
			return error instanceof assert.AssertionError;
		});
	}
	for(const alter of [
		m=>{m["vendor/autoload.php"]+=" ";}
		, m=>{m[installed]=m[installed].replace("1.0.0","2.0.0");}
		, m=>{m[installed]=m[installed].replace("pair-feed","primary-feed");}
	]) {
		const other=structuredClone(report);
		alter(other.metadata.pair);
		const receipt={reports: {[name]: other}};
		await assert.rejects(reconcileZendOwnerRecord(name,raw,receipt,templates),assert.AssertionError);
	}
}
