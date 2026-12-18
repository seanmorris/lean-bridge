/** @file Qualify closed generic, implicit and instance applications through the stock SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeSpecializationTargets} from "../../tests/helpers/native-specialization-install.mjs";
import {specializationSelection,specializedApplications,specializationShapes} from "./candidate-specialization.mjs";
import {inspectStockValueSdk,nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

const source="a4578c3de5657f52e602449a567eb43e1b0be32015ce9a3bad793a3de75ca693";
export const specializationTrees={ordinary: "4029538989c07ea9b155c46f10a7d81131f88a6202453291219ab355e70ef5d1",reviewed: "d7a46721c12c4019eba9af4546cddcb393a37a71972aec667406995dc7ddae01"};
const path=r=>r==="ordinary"?"ordinary-source":"reviewed-ir";
/**
 * Reuse only immutable caller and probe identities from the earlier run.
 *
 * @param route - Author form.
 * @param host - Language of the public caller.
 */
async function reference(route,host)
{
	assert.ok(nestedRoutes.includes(route)&&nestedHosts.includes(host));
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/native-specializations.json",import.meta.url));
	assert.equal(sha256(b),"cc3f9c733ca59e77d4cb7c5e82170a0d155dc75e03c3c8c44ed981e91f8c74b5");
	const r=JSON.parse(b).routes.find(v=>v.route===path(route));assert.equal(r.sourceTree,specializationTrees[route]);return r.rows.find(v=>v.host===host);
}
/**
 * Pin the original public caller (including the observed non-default Lean instance).
 *
 * @param route - Independent author form.
 * @param host - C or C++.
 * @param read - Immutable product source reader.
 */
export async function specializationCaller(route,host,read)
{
	const f=await reference(route,host),b=read("tests/fixtures/specialization-consumers/"+host+"."+host);
	assert.equal(sha256(b),f.source);return b;
}
/**
 * Reconcile the actual header probes, not just an absent open name in a manifest.
 *
 * @param row - SDK and public header observation.
 * @param trial - Positive, four refused and positive recovery compiles in the moved SDK.
 */
export async function checkSpecializationControls(row,trial)
{
	const route=nestedRoutes.find(r=>path(r)===row.path),old=await reference(route,row.profile);
	assert.deepEqual(trial.controls,{...old.probes,header: row.header});
}
/**
 * Inspect both complete packages for one author and their exact, runnable Lean applications.
 *
 * @param dir - Build and receipt directory.
 * @param route - Author form.
 * @param read - Read original sources at the candidate.
 * @param visit - Deploy a release or return its original trial.
 * @param blobs - Directory retaining the physical archive bytes.
 */
export async function inspectSpecializations(dir,route,read,visit,blobs=dir)
{
	const {configuration,expected}=specializationSelection(path(route)),callers={};
	for(const h of nestedHosts)callers[h]=await specializationCaller(route,h,read);
	return inspectStockValueSdk(dir,route,visit,blobs,{
		name: "specialized"
		, module: "Specialized"
		, source
		, expected
		, tree: specializationTrees[route]
		, configuration: {...configuration,targets: Object.fromEntries(nestedHosts.map(h=>nativeSpecializationTargets[h]))}
		, lean: read("tests/fixtures/onboarding/native-specializations/Specialized.lean")
		, header: h=>"include/specialized."+(h==="cpp"?"hpp":"h")
		, checkControls: checkSpecializationControls
		, witness: (ir,h,header)=>{
			const observed=specializedApplications(ir);assert.deepEqual(observed,specializedApplications(expected));
			for(const name of ["echo_word","choose_word","first_text_word","double_word"])assert.ok(header.includes(name+"("));
			const caller=callers[h],checks=h==="c"?2016:2011;
			return {caller,sites: specializationShapes.map(s=>s+"/signature"),values: {checks},stdout: "specialization-ok:"+checks+"\n",checks};
		}
	});
}
/**
 * Only three closed signatures per language and author; refusal controls do not earn additional cells.
 *
 * @param rows - Four independently checked packages.
 */
export async function specializationSdkPositions(rows)
{
	assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);
	const ids=[];
	for(const route of nestedRoutes)
	{
		const group=rows.filter(r=>r.path===path(route));assert.deepEqual(group.map(r=>r.profile).sort(),nestedHosts);
		for(const key of ["binding","model","receipt"])assert.equal(new Set(group.map(r=>r[key])).size,1);
		for(const r of group)
		{
			const old=await reference(route,r.profile);
			assert.deepEqual([r.caller,r.tree,r.sites,r.checks,r.stdout],[old.source,specializationTrees[route],specializationShapes.map(s=>s+"/signature"),old.checks,sha256("specialization-ok:"+old.checks+"\n")]);
			assert.equal(r.archive.path,"archives/specialized-1.0.0-"+r.profile+".tar.gz");
			for(const k of [r.archive.sha256,r.header,r.runtime,r.model,r.binding,r.receipt,r.manifest])assert.match(k,/^[0-9a-f]{64}$/u);
			for(const shape of specializationShapes)ids.push([r.profile,shape,r.path,"signature"].join("/"));
		}
	}
	assert.equal(new Set(ids).size,12);return ids.sort();
}
