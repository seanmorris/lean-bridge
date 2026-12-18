/** @file Bind five concrete Tariff call sites to the two already-reproduced sets of installed SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {applicationContract} from "./candidate-application-callback.mjs";
import {tariffContract} from "./candidate-tariff.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {verifiedNativeFunctionPositions} from "./successor-native-functions-upload.mjs";

export const tariffOutput="tariff:39,42,43,44\ntariff:89,42,93,94\ncallbacks:4,4,4\n";
export const tariffParent="425ec319e1d3f59300a900e24a43df6c85f011deb2f6072bb6d8b12170372924";
export const tariffPasses=["first","second"];
const sites=["callback/field","closure/field","closure/parameter","closure/callback-parameter","closure/callback-result"];
const checks=["source-released","closed-rejected","uint32-wrap","host-field","visitor","staged-reply","failed-then-recovered"];

/** Read and revalidate the original archive, receipt and loader identities for both independent builds. */
export async function tariffOrigin()
{
	const bytes=await readFile(new URL("../../docs/evidence/successor-c601940/native-functions-hosted.json",import.meta.url));
	assert.equal(sha256(bytes),tariffParent);const parent=JSON.parse(bytes);verifiedNativeFunctionPositions(parent);return parent;
}
/**
 * Select the actual application code for the public interface; WIT and native C differ only by their public prefix.
 *
 * @param host - Target from the authenticated parent receipt.
 */
export async function tariffCaller(host)
{
	assert.ok(["c","cpp","wit-wasi"].includes(host));const cpp=host==="cpp";
	const raw=await readFile(new URL("../../tests/fixtures/successor-tariff/consumer."+(cpp?"cpp":"c"),import.meta.url));
	return host==="wit-wasi"?Buffer.concat([Buffer.from("#define TARIFF_WIT 1\n"),raw]):raw;
}
/**
 * Check argument, result, field and higher-order directions in the original compiler model.
 *
 * @param ir - Binding contract read from this specific author build.
 */
export function tariffFieldSites(ir)
{
	const field=tariffContract(ir),forward=applicationContract(ir);
	assert.deepEqual([field.function,field.chooser],[forward.function,forward.chooser]);
	const get=name=>{const ds=ir.declarations.filter(d=>d.id==="lean:Owned."+name);assert.equal(ds.length,1);return ds[0];};
	const uint={kind: "primitive",name: "uint32"};
	assert.deepEqual(get("makeTariff").parameters.map(p=>p.type),[uint]);
	assert.deepEqual(get("applyTariff").parameters.map(p=>p.type),[{kind: "named",id: field.record},uint]);
	assert.deepEqual(get("applyTariff").result.type,uint);assert.deepEqual(get("stagedQuote").result.type,uint);
	return [...sites];
}
/**
 * Use the provider set from the authenticated SDK rather than trusting the downstream trial to specify it.
 *
 * @param parent - Original receipt, already accepted by tariffOrigin.
 * @param i - Package index.
 * @param pass - The source build corresponding to this trial.
 */
export async function tariffTrialInputs(parent,i,pass)
{
	assert.ok(tariffPasses.includes(pass));const r=parent.rows[i],caller=await tariffCaller(r.host);
	const providers=parent.observations[pass][i].deployment.stages.installed.pkgConfig.providers;
	const selected=Object.fromEntries(Object.entries(providers).map(([n,p])=>[n,p.sha256]));
	const row={...r,profile: r.host,caller: sha256(caller),checks,stdout: sha256(tariffOutput),libraries: Object.keys(selected).sort()};
	return {row,caller,selected};
}
/**
 * Require independent calls on both builds and linkers, with unchanged executables at three installation paths.
 *
 * @param data - New downstream run observations.
 * @param parent - Sealed predecessor, independently replayed.
 * @param [parentDigest] - Independently authenticated receipt for this product's native SDKs.
 */
export async function tariffFieldPositions(data,parent,parentDigest=tariffParent)
{
	assert.equal(sha256(canonicalJson(parent)),parentDigest);assert.deepEqual([data.product,data.parent,data.origin],[parent.product,parentDigest,parent.hosted]);
	assert.equal(data.trials.length,12);const ids=[];
	for(const [j,pass] of tariffPasses.entries())for(const [i,original] of parent.rows.entries())
	{
		const {row,selected}=await tariffTrialInputs(parent,i,pass),t=data.trials[j*parent.rows.length+i];
		assert.deepEqual([t.pass,t.host,t.route,t.model,t.binding,t.sites],[pass,original.host,original.route,original.model,original.binding,sites]);
		checkValueTrial(t.trial,row,"tariff fields",selected);
		assert.deepEqual(t.trial.buildTree.selected,selected);
		if(j===0)for(const id of sites)
		{
			const [shape,position]=id.split("/");
			ids.push([t.host,shape,t.route==="ordinary"?"ordinary-source":"reviewed-ir",position].join("/"));
		}
	}
	assert.equal(new Set(ids).size,30);return ids.sort();
}
/**
 * Identify a canonical observation in the hosted job log.
 *
 * @param v - The complete observation.
 */
export const tariffHash=v=>sha256(canonicalJson(v));
