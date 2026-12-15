/** @file Verify Composer signature installations against the corresponding producer and control records. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {composerSignatures} from "./candidate-composer-signatures.mjs";
import {checkComposerSignatureBuild,composerSignatureHistory,composerSignatureHistoryPin} from "./repaired-composer-signature-builds.mjs";
import {repairedComposerSignatureVerifier} from "./repaired-composer-signature-origin.mjs";
import {composerSignatureImage} from "./stock-composer-signature-callers.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),routes=["ordinary-source","reviewed-ir"];
export const stockComposerSignatureControls={
	defaults: "15661506a6dc9a2df13bccc999788c5c3dbda156754d891c35c7e610983cc17e"
	, dependent: "efaf9580a14c344e3d79bf07ff080a96020b6b956abc82d1317299b15a73f2e1"
	, specializations: "9bcc9f7b8fcefdc51a5f5ad4206d6e1596962db08f93029e7149df13724d0045"
};
const repairedPins={
	defaults: "8951d9909accfa4024b60110c2b2f77b8b255226fce2c9fe4c0c35b2d90788b3"
	, dependent: "723be4faea806d36164f6d09bc793553be91aff6f163154aca327aa8fd64b81f"
	, specializations: "34c4d6a82a9572284cb59f4d75b071c952d27bdb6de948ed26b68e02ca5320e9"
};
/**
 * Collect each Composer signature once across all independently installed suites.
 *
 * @param bytes - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedComposerSignatures(bytes,existing)
{
	const h=await composerSignatureHistory(),seen=new Set(existing),ids=[],uploads=new Set();
	for(const [suite,pin] of Object.entries(repairedPins))
	{
		const repaired=await bytes("composer-"+suite+"-installs.json");assert.equal(sha256(repaired),pin);
		const r=JSON.parse(repaired);
		assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.log],[49070690801,150943307393,"6667f17d950b937c188d9aa5314757f29b8337b7115cca5f9e50e661b77a195d"]);
		for(const a of Object.values(r.hosted.uploads))
		{assert.ok(!uploads.has(a.upload));uploads.add(a.upload);}
		for(const k of stockComposerSignaturePositions(suite,h,await bytes("composer-"+suite+"-install-control.json"),r,seen))
		{seen.add(k);ids.push(k);}
	}
	assert.equal(uploads.size,6);assert.equal(ids.length,10);return ids;
}
/**
 * Check both author routes against the corresponding stock Composer installations.
 *
 * @param suite - Signature or application suite selected by the ledger.
 * @param history - Previously verified build and deployment records.
 * @param installs - Independent stock-client installation results.
 */
export function checkStockComposerSignatureInstalls(suite,history,installs)
{
	assert.equal(hash(history),composerSignatureHistoryPin);const s=composerSignatures[suite],name="example/"+s.package;
	assert.deepEqual(installs.map(v=>v.route),routes);
	for(const r of installs)
	{
		const {group,pkg,trials}=history.suites[suite][r.route],obs=trials.first.clients["php-native"].observations;
		assert.deepEqual([r.receipt,r.archive,r.image],[pkg.receipt,pkg.artifact,composerSignatureImage]);
		const libs=Object.entries(pkg.libs).filter(([k])=>k.startsWith("native/linux-x64/libcomponent_"));assert.equal(libs.length,1);
		assert.deepEqual(r.observations.map(o=>o.caller),["original","boundary"]);
		for(const [i,{caller,sources,calls}] of r.observations.entries())
		{
			const src=obs[i],result={api: pkg.api,component: libs[0][1].sha256,stdout: s[caller]},both={strict: result,weak: result};
			assert.deepEqual([caller,sources],[src.id,{weak: src.source,strict: src.strict}]);
			assert.deepEqual(calls,{
				php: group.tools.version
				, phpSha256: group.tools.php
				, composerSha256: group.tools.composer
				, direct: {[name]: "1.0.0"}
				, resolved: {[name]: "1.0.0","brick/math": "1.0.0"}
				, observations: {installed: both,relocated: both}});
		}
	}
}
/**
 * Authenticate the original Composer applications before comparing the repaired release.
 *
 * @param suite - Signature or application suite selected by the ledger.
 * @param history - Previously verified build and deployment records.
 * @param raw - Unparsed bytes of the retained receipt.
 */
export function readStockComposerSignatureControl(suite,history,raw)
{
	assert.equal(sha256(raw),stockComposerSignatureControls[suite]);const r=JSON.parse(raw);
	assert.deepEqual([r.scope,r.suite,r.product,r.history,r.hosted,r.comparison,r.log],["stock-composer-signature-control",suite,corpusCandidate,composerSignatureHistoryPin,history.hosted,history.comparison[suite],history.log]);
	checkStockComposerSignatureInstalls(suite,history,r.installs);return r;
}
/**
 * Credit only the signatures exercised by the matching Composer applications.
 *
 * @param suite - Signature or application suite selected by the ledger.
 * @param history - Previously verified build and deployment records.
 * @param controlBytes - Original installation control, before decoding and verification.
 * @param repaired - Repaired release and installation records.
 * @param existing - Positions already credited by other release receipts.
 */
export function stockComposerSignaturePositions(suite,history,controlBytes,repaired,existing)
{
	const control=readStockComposerSignatureControl(suite,history,controlBytes),{builds,installs}=repaired;
	assert.deepEqual([repaired.scope,repaired.suite,builds.suite,builds.product,builds.verifier,builds.history,hash(builds),repaired.hosted.attempt],
		["stock-repaired-composer-signatures",suite,suite,workshopPackageProduct,repairedComposerSignatureVerifier,composerSignatureHistoryPin,repaired.comparison,1]);
	assert.deepEqual(Object.keys(repaired.hosted.uploads).sort(),routes);hex(repaired.hosted.log);
	for(const k of ["run","job"])assert.ok(Number.isSafeInteger(repaired.hosted[k])&&repaired.hosted[k]>0);
	const uploads=new Set();for(const {upload,bytes,digest} of Object.values(repaired.hosted.uploads))
	{
		assert.ok(Number.isSafeInteger(upload)&&upload>0&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=140*2**20);assert.match(digest,/^sha256:[a-f0-9]{64}$/u);uploads.add(upload);
	}
	assert.equal(uploads.size,2);assert.deepEqual(builds.rows.map(r=>r.route),routes);
	assert.equal(hash(Object.fromEntries(builds.rows.map(r=>[r.route,r.group]))),repaired.groups);
	const roots=new Set(),ids=[];
	for(const row of builds.rows)
	{
		const old=history.suites[suite][row.route],review=old.group.route==="ordinary-source"?null:composerSignatures[suite].reviewPin??"9eeaf66d36179833abfec6748f5bf666760af36d29a7fcbe3577e99ab956d97e";
		hex(row.group);assert.equal(row.builds.length,2);assert.equal(row.trials.length,2);
		assert.notEqual(row.trials[0].original,row.trials[1].original);
		for(const [i,b] of row.builds.entries())
		{
			hex(b.config);hex(row.trials[i].original);assert.equal(b.config,row.builds[0].config);
			checkComposerSignatureBuild(b,old.pkg,b.config,review,row.route,i?"second":"first",roots);assert.equal(row.trials[i].semantic,old.group.trials[i].semantic);
		}
		const oldObs=old.trials.first.clients["php-native"].observations;
		assert.deepEqual(row.observed,{archive: old.pkg.artifact.sha256,outputs: oldObs.map(o=>[o.cold,o.relocated])});
		for(const shape of {defaults: ["optional-parameter"],dependent: ["dependent"],specializations: ["generic","implicit","instance"]}[suite])ids.push(["php-native",shape,row.route,"signature"].join("/"));
	}
	assert.equal(roots.size,8);checkStockComposerSignatureInstalls(suite,history,installs);assert.deepEqual(installs,control.installs);
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
