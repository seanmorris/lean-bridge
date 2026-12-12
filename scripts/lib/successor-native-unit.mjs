/** @file Reuse the previously qualified callback SDKs, but never their broad callback test as a witness for a Unit slot. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {nativeUnitOutcome} from "./candidate-c-family-unit.mjs";
import {unitCallbackContract} from "./candidate-jvm-unit.mjs";
import {nestedProduct as product} from "./successor-native-nested.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";

const parents={c: "16685fcc72f47e8494745549c219d02031535020ca59d43f09f55776851f3999",cpp: "811ac357fca88a514add3d66978c8ca156ce3ba4d294ce08e6b5f5a74e025fa1"};
const callers={c: "319acd38dada2628718af54c28c3838ab08ce6af0baba3d850e6a640262a3588",cpp: "cccaa024c66c0a5e5608a56931ecec2556215f067440342bd4d74a6cf1245762"};
const names={c: "callables",cpp: "callables-api"};
export const unitContract={shape: "unit",position: "callback-parameter",callback: "bridge:Callback931987aafb5308e9a820",exports: ["lean:Callables.callUnit","lean:Callables.twiceUnit"]};
export const unitRoutes=["ordinary-source","reviewed-ir"],unitPasses=["first","second"];
/**
 * Bind the immutable public program to the original two-build successor receipt, not to a frozen or newly rebuilt SDK.
 *
 * @param host - C or C++.
 */
export async function unitInputs(host)
{
	assert.ok(Object.hasOwn(parents,host));const bytes=await readFile(new URL("../../docs/evidence/successor-c601940/native-callbacks/"+host+"-callables-hosted.json",import.meta.url));
	const caller=await readFile(new URL("../../tests/fixtures/candidate-unit-consumers/UnitCaller."+host,import.meta.url)),parent=JSON.parse(bytes);
	assert.equal(sha256(bytes),parents[host]);assert.equal(sha256(caller),callers[host]);assert.deepEqual([parent.product,parent.suite,Object.keys(parent.routes).sort()],[product,host+"-callables",unitRoutes]);
	for(const r of Object.values(parent.routes))assert.equal(r.archive.path,"archives/"+names[host]+"-1.0.0-"+host+".tar.gz");
	return {host,parent,caller,pin: parents[host]};
}
/**
 * Unlike the original broad caller, only the dedicated Unit caller's output and five observed callbacks count here.
 *
 * @param host - Native language.
 * @param route - Author selection.
 * @param r - Release identities from the pinned two-build parent.
 */
export function unitRow(host,route,r)
{
	return {profile: host,path: route,archive: r.archive,receipt: r.receipt,model: r.model,binding: r.binding,manifest: r.manifest,runtime: r.runtime,header: r.header,caller: callers[host],checks: 5,stdout: sha256(nativeUnitOutcome[host]+"\n"),libraries: Object.keys(r.selected).sort(),selected: r.selected};
}
/**
 * Recheck the per-pass receipt and compiler output, and authenticate the entire tar before installing it.
 *
 * @param root - Digest-verified original Actions ZIP.
 * @param host - C or C++.
 * @param pass - First or second original cold build.
 * @param route - Source or reviewed author.
 * @param r - Facts from the already verified parent receipt.
 */
export async function unitArchive(root,host,pass,route,r)
{
	const folder=join(root,pass,route),blobs=join(root,"first",route,"handoff");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(folder,"handoff/package-set-receipt.json"),artifactRoot: blobs});
	const [p]=receipt.packages;assert.deepEqual([receipt.packages.length,result.receiptSha256,p.target,p.runtimeIdentity,p.artifacts],[1,r.receipt,host,r.runtime,[r.archive]]);
	const model=await readFile(join(folder,"model.json"));assert.equal(sha256(model),r.model);const m=JSON.parse(model);
	assert.deepEqual([m.sourceIdentity.sourceTreeSha256,m.bindingIrSha256,Boolean(m.sourceIdentity.reviewedBindingIr)],[r.source,r.binding,route==="reviewed-ir"]);
	assert.deepEqual(unitCallbackContract(m.bindingIr),unitContract);
	const bytes=await readFile(join(blobs,r.archive.path)),files=readClosedPackageTarGz(bytes,{root: basename(r.archive.path,".tar.gz")});
	assert.deepEqual([bytes.length,sha256(bytes)],[r.archive.bytes,r.archive.sha256]);
	const raw=files.get("lean-bridge-package.json");assert.equal(sha256(raw),r.manifest);const manifest=JSON.parse(raw);
	assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].sort());
	for(const [path,expected] of Object.entries(manifest.files))
	{const b=files.get(path);assert.deepEqual({bytes: b.length,sha256: sha256(b)},expected,path);}
	assert.deepEqual([manifest.bindingIrSha256,manifest.runtimeIdentity,manifest.ecosystem,p.name,manifest.pkgConfig],[r.binding,r.runtime,host,names[host],p.name]);
	assert.deepEqual(files.get("share/lean-bridge/component/model.json"),model);assert.equal(sha256(files.get("include/callables."+(host==="c"?"h":"hpp"))),r.header);
	for(const [n,d] of Object.entries(r.selected))assert.equal(manifest.files["lib/"+n].sha256,d);
	files.clear();return {row: unitRow(host,route,r),bytes};
}
/**
 * Reconstruct the four Unit positions from both real installations per author, including the two linkers and an occupied old prefix.
 *
 * @param rows - Ordered host/route rows.
 */
export async function nativeUnitPositions(rows)
{
	assert.equal(rows.length,4);const ids=[];
	for(const host of Object.keys(parents))
	{
		const {parent}=await unitInputs(host);
		for(const route of unitRoutes)
		{
			const r=rows[ids.length],row=unitRow(host,route,parent.routes[route]);assert.deepEqual([r.parent,r.row,r.contract,Object.keys(r.trials).sort()],[parents[host],row,unitContract,unitPasses]);
			for(const p of unitPasses)checkValueTrial(r.trials[p],row,"unit",row.selected);
			ids.push([host,"unit",route,"callback-parameter"].join("/"));
		}
	}
	return ids.sort();
}
