/** @file Qualify both authors of a copied-value API with their original C/C++ clients and stock SDK interfaces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {inspectNestedSdk,nestedDeploymentPositions,nestedHosts,nestedProduct,nestedReference,nestedRoutes,nestedTrees} from "./lib/successor-native-nested.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeSiteBuilds,nativeSiteControl} from "./lib/repaired-native-site-builds.mjs";
import {inspectSubtypeSite,siteCaller,subtypeSiteFamily,subtypeSitePositions} from "./lib/successor-native-subtype-sites.mjs";
import {inspectSpecializations,specializationCaller,specializationSdkPositions,specializationTrees} from "./lib/successor-native-specializations.mjs";
import {nativeSpecializationProbes} from "./lib/candidate-native-specialization-probes.mjs";
import {containerSpec} from "./lib/successor-native-container-sites.mjs";
import {fixedFinSpec} from "./lib/successor-fixed-fin-sdk.mjs";
import {nativeFinCallbackSpec} from "./lib/successor-native-fin-callbacks.mjs";
import {nativeRecursiveFieldSpec} from "./lib/successor-native-recursive-field.mjs";

const [checkout,dest,suite="nested-records",...extra]=process.argv.slice(2),repair=extra[0]==="--repair";assert.ok(dest);assert.deepEqual(extra,repair?["--repair"]:[]);
const product=repair?workshopPackageProduct:nestedProduct;
const container=["aliases","lists"].includes(suite);
const finCallback=["fin-callback-input","fin-callback-reply"].includes(suite);
assert.ok(container||finCallback||["nested-records","subtype-scalar","subtype-field","specializations","fixed-fin","recursive-field"].includes(suite));
const family=suite.startsWith("subtype-")?suite.slice(8):null,site=family&&subtypeSiteFamily(family),special=suite==="specializations",label=suite==="nested-records"?"Nested SDK":suite+" SDK";
const p=await realpath(checkout),out=resolve(dest),preflight=dest==="--preflight";process.chdir(p);
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=d=>git(d,"rev-parse","HEAD").toString().trim(),read=f=>git(p,"show",product+":"+f);
const clean=()=>{assert.equal(head(p),product);assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);};clean();
const verifier=head(fileURLToPath(new URL("..",import.meta.url))),load=f=>import(pathToFileURL(join(p,f)));
const setup=async ()=>{
	if(suite==="recursive-field")return nativeRecursiveFieldSpec;
	if(suite==="fixed-fin")return fixedFinSpec;
	if(finCallback)
	{
		const spec=nativeFinCallbackSpec(suite);return {...spec,caller: (route,h)=>spec.caller(route,h,read)};
	}
	if(container)return containerSpec(suite);
	if(special)
	{
		const {nativeSpecializationSignatures: s,nativeSpecializations: forms,nativeSpecializationTargets: t}=await load("tests/helpers/native-specialization-install.mjs");
		const {reviewedNativeSpecializationIr: review}=await load("tests/helpers/reviewed-native-specialization-fixture.mjs");
		return {fixture: "tests/fixtures/onboarding/native-specializations"
			, pins: specializationTrees
			, review
			, inspect: inspectSpecializations
			, positions: specializationSdkPositions
			, caller: (r,h)=>specializationCaller(r,h,read)
			, config: r=>({schemaVersion: 1,modules: ["Specialized"],...r==="ordinary"?{exports: Object.keys(s),specializations: forms}:{},targets: Object.fromEntries(nestedHosts.map(h=>t[h]))})};
	}
	if(site)
	{
		const scalar=family==="scalar",native=await load(scalar?"tests/helpers/structural-subtype-installed-fixture.mjs":"tests/helpers/nominal-primitive-subtype-native-fixture.mjs");
		const review=scalar?native.structuralSubtypeReview:(await load("tests/helpers/nominal-primitive-subtype-fixture.mjs")).nominalPrimitiveSubtypeReview;
		return {fixture: "tests/fixtures/onboarding/"+site.fixture
			, pins: site.trees
			, review: ()=>scalar?review():review(false)
			, config: r=>scalar?native.structuralSubtypeConfiguration(r,nestedHosts):native.nominalPrimitiveSubtypeNativeConfiguration(r,"full")
			, inspect: (...args)=>inspectSubtypeSite(family,...args)
			, positions: rows=>subtypeSitePositions(family,rows)
			, caller: (r,h)=>siteCaller(family,r,h,read)};
	}
	const nested=await load("tests/helpers/nested-checked-record-native-fixture.mjs");
	return {fixture: (await load("tests/helpers/nested-checked-record-fixture.mjs")).nestedCheckedRecordFixture
		, pins: nestedTrees
		, review: ()=>nested.nestedCheckedRecordNativeReview("full")
		, config: r=>nested.nestedCheckedRecordNativeConfiguration(r,"full")
		, inspect: inspectNestedSdk
		, positions: nestedDeploymentPositions
		, caller: async(r,h)=>{const b=await nested.nestedCheckedRecordNativeCaller(h,r,"full");assert.equal(sha256(b),(await nestedReference(r)).callers[h].source);return b;}};
};
const {fixture,pins,config,review,inspect,positions,caller: checkCaller,reviewFile="api.binding-ir.json"}=await setup();
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const environment=nativeFixtureEnvironment(nestedHosts),rows={},roots={},trials={},trees={},hash=v=>sha256(canonicalJson(v));
const control=repair?await nativeSiteControl(suite):null,captures=[];
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	rows[pass]=[];trials[pass]=[];roots[pass]={};
	for(const route of nestedRoutes)
	{
		const dir=join(out,pass,route),work=await mkdtemp(join(tmpdir(),"nested-sdk-build-")),projectRoot=join(work,"author"),outputRoot=join(work,"release");
		const path=route==="ordinary"?"ordinary-source":"reviewed-ir";let build;
		try
		{
			await cp(join(p,fixture),projectRoot,{recursive: true});await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(config(route)));
			if(route==="reviewed")await writeFile(join(projectRoot,reviewFile),canonicalJson(review()),{flag: "wx"});
			for(const h of nestedHosts)
			{
				const program=await checkCaller(route,h);
				if(repair)assert.equal(sha256(program),control.rows.find(r=>r.path===path&&r.profile===h).caller);
			}
			const tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256;if(trees[route])assert.equal(tree,trees[route]);trees[route]=tree;
			assert.equal(tree,pins[route]);if(repair)assert.equal(tree,control.trees[route]);
			if(preflight)continue;
			roots[pass][route]=sha256(work);console.log(label,pass,route,"started",roots[pass][route]);
			await mkdir(dir,{recursive: true});const options={projectRoot,outputRoot,targets: nestedHosts,environment,cache: {policy: "off",directory: null}};
			const result=await buildCanonicalProject(options);
			if(repair)
			{
				assert.deepEqual([result.project,result.output,result.targets],[projectRoot,outputRoot,nestedHosts]);
				build={
					pass
					, route: path
					, author: sha256(await realpath(result.project))
					, output: sha256(await realpath(result.output))
					, tree
					, cache: options.cache
					, targets: result.targets
					, binding: result.bindingIrSha256
					, runtime: result.nativeRuntimeIdentity};
			}
			assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,tree);
			await retainPackageSetEvidence(outputRoot,join(dir,"handoff"));await copyFile(join(outputRoot,"native/component/model.json"),join(dir,"model.json"));
		}
		finally
		{await rm(work,{recursive: true,force: true});}
		const checked=await inspect(dir,route,read,async ({row,archive,caller,values,stdout: expected})=>callbackSdkMove(row,archive,caller,{
			...special?{checkInstalledHeader: include=>nativeSpecializationProbes(row.profile,include)}:{}
			, normalize: stdout=>{
				if(family==="scalar"||special||container||finCallback||suite==="fixed-fin"||suite==="recursive-field")
				{assert.equal(stdout,expected);return stdout;}
				assert.deepEqual(JSON.parse(stdout),values);return canonicalJson(values);
			}
		}));
		for(const {row,trial} of checked)
		{
			assert.equal(row.tree,trees[route]);await writeFile(join(dir,row.profile+".json"),canonicalJson(trial),{flag: "wx"});
			rows[pass].push(row);trials[pass].push(hash(trial));
			if(pass==="second")
			{
				const first=rows.first.find(v=>v.path===row.path&&v.profile===row.profile);assert.deepEqual(row,first);
				await rm(join(dir,"handoff",row.archive.path));
			}
		}
		if(repair)
		{
			const capture={...build,receipt: checked[0].row.receipt,archives: checked.map(v=>v.row.archive.sha256)};
			captures.push(capture);console.log("SDK build capture",suite,pass,route,hash(capture));
		}
		console.log(label,pass,route,"verified",hash(checked));clean();
	}
}
assert.notEqual(trees.ordinary,trees.reviewed);
if(preflight)console.log("Verified both author trees and their four original callers:",suite,trees);
else
{
	assert.equal(new Set(Object.values(roots).flatMap(Object.values)).size,4);assert.deepEqual(rows.first,rows.second);
	await positions(rows.first);
	const b=canonicalJson({product,verifier,trees,roots,rows: rows.first,trials,...repair?{captures,rootHash: nativeSiteBuilds(captures,rows.first,control)}:{}});
	await writeFile(join(out,"comparison.json"),b,{flag: "wx"});console.log(label+" paired",sha256(b));
}
