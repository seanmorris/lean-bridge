/** @file Qualify both authors of a copied-value API with their original C/C++ clients and stock SDK interfaces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,cp,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {inspectNestedSdk,nestedDeploymentPositions,nestedHosts,nestedProduct as product,nestedReference,nestedRoutes,nestedTrees} from "./lib/successor-native-nested.mjs";
import {inspectSubtypeSite,siteCaller,subtypeSiteFamily,subtypeSitePositions} from "./lib/successor-native-subtype-sites.mjs";

const [checkout,dest,suite="nested-records",...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
assert.ok(["nested-records","subtype-scalar","subtype-field"].includes(suite));
const family=suite==="nested-records"?null:suite.slice(8),site=family&&subtypeSiteFamily(family),label=site?suite+" SDK":"Nested SDK";
const p=await realpath(checkout),out=resolve(dest),preflight=dest==="--preflight";process.chdir(p);
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=d=>git(d,"rev-parse","HEAD").toString().trim(),read=f=>git(p,"show",product+":"+f);
const clean=()=>{assert.equal(head(p),product);assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);};clean();
const verifier=head(fileURLToPath(new URL("..",import.meta.url))),load=f=>import(pathToFileURL(join(p,f)));
const nested=await load("tests/helpers/nested-checked-record-native-fixture.mjs");
const nominal=await load("tests/helpers/nominal-primitive-subtype-native-fixture.mjs"),structural=await load("tests/helpers/structural-subtype-installed-fixture.mjs");
const {nominalPrimitiveSubtypeReview}=await load("tests/helpers/nominal-primitive-subtype-fixture.mjs");
const fixture=site?"tests/fixtures/onboarding/"+site.fixture:(await load("tests/helpers/nested-checked-record-fixture.mjs")).nestedCheckedRecordFixture;
const config=r=>family==="scalar"?structural.structuralSubtypeConfiguration(r,nestedHosts):family==="field"?nominal.nominalPrimitiveSubtypeNativeConfiguration(r,"full"):nested.nestedCheckedRecordNativeConfiguration(r,"full");
const review=()=>family==="scalar"?structural.structuralSubtypeReview():family==="field"?nominalPrimitiveSubtypeReview(false):nested.nestedCheckedRecordNativeReview("full");
const inspect=site?(...args)=>inspectSubtypeSite(family,...args):inspectNestedSdk;
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const environment=nativeFixtureEnvironment(nestedHosts),rows={},roots={},trials={},trees={},hash=v=>sha256(canonicalJson(v));
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	rows[pass]=[];trials[pass]=[];roots[pass]={};
	for(const route of nestedRoutes)
	{
		const dir=join(out,pass,route),work=await mkdtemp(join(tmpdir(),"nested-sdk-build-")),projectRoot=join(work,"author"),outputRoot=join(work,"release");
		try
		{
			await cp(join(p,fixture),projectRoot,{recursive: true});await writeFile(join(projectRoot,"lean-bridge.exports.json"),canonicalJson(config(route)));
			if(route==="reviewed")await writeFile(join(projectRoot,"api.binding-ir.json"),canonicalJson(review()),{flag: "wx"});
			if(site)for(const h of nestedHosts)siteCaller(family,route,h,read);
			else
			{
				const ref=await nestedReference(route);for(const h of nestedHosts)assert.equal(sha256(await nested.nestedCheckedRecordNativeCaller(h,route,"full")),ref.callers[h].source);
			}
			const tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256;if(trees[route])assert.equal(tree,trees[route]);trees[route]=tree;
			assert.equal(tree,(site?.trees??nestedTrees)[route]);
			if(preflight)continue;
			roots[pass][route]=sha256(work);console.log(label,pass,route,"started",roots[pass][route]);
			await mkdir(dir,{recursive: true});await buildCanonicalProject({projectRoot,outputRoot,targets: nestedHosts,environment,cache: {policy: "off",directory: null}});
			assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,tree);
			await retainPackageSetEvidence(outputRoot,join(dir,"handoff"));await copyFile(join(outputRoot,"native/component/model.json"),join(dir,"model.json"));
		}
		finally
		{await rm(work,{recursive: true,force: true});}
		const checked=await inspect(dir,route,read,async ({row,archive,caller,values})=>callbackSdkMove(row,archive,caller,{
			normalize: stdout=>{
				if(family==="scalar")
				{assert.equal(stdout,"structural-subtype-ok:"+values.checks+"\n");return stdout;}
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
		console.log(label,pass,route,"verified",hash(checked));clean();
	}
}
assert.notEqual(trees.ordinary,trees.reviewed);
if(preflight)console.log("Verified both author trees and their four original callers:",suite,trees);
else
{
	assert.equal(new Set(Object.values(roots).flatMap(Object.values)).size,4);assert.deepEqual(rows.first,rows.second);
	if(site)subtypeSitePositions(family,rows.first);else await nestedDeploymentPositions(rows.first);
	const b=canonicalJson({product,verifier,trees,roots,rows: rows.first,trials});await writeFile(join(out,"comparison.json"),b,{flag: "wx"});console.log(label+" paired",sha256(b));
}
