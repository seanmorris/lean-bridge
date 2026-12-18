/** @file Ensure a second copy at the old prefix and sanitizer coverage cannot be hidden by successful stdout. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkOwnerMove} from "../../scripts/lib/successor-owned-native.mjs";
import {checkOwnerBuildRoots} from "../../scripts/lib/repaired-owner-builds.mjs";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {tmpdir} from "node:os";

test("the observer sees the original test's completed build without replacing its options or its return value",async t=>{
	const root=await mkdtemp(join(tmpdir(),"ownership-observer-"));t.after(()=>rm(root,{recursive: true,force: true}));
	for(const path of ["tests","src/build","author","producer/native/component","observations"])await mkdir(join(root,path),{recursive: true});
	const tree=sha256("fixture"),binding=sha256("binding");
	await writeFile(join(root,"producer/native/component/model.json"),JSON.stringify({sourceIdentity: {sourceTreeSha256: tree},bindingIrSha256: binding}));
	await writeFile(join(root,"src/build/canonical-build.mjs"),"export const buildCanonicalProject=async options=>({options,bindingIrSha256:"+JSON.stringify(binding)+"});");
	const testFile="tests/owned-checked-record-native-packaging.test.mjs";
	const caller='import assert from "node:assert/strict";import {buildCanonicalProject} from "../src/build/canonical-build.mjs";const options={projectRoot:"author",outputRoot:"producer",cache:{policy:"off",directory:null},targets:["c","cpp"]};assert.equal((await buildCanonicalProject(options)).options,options);';
	await writeFile(join(root,testFile),caller);
	const preload=new URL("../../scripts/observe-native-owner-build.mjs",import.meta.url).href;
	execFileSync(process.execPath,["--import",preload,testFile],{cwd: root,env: {...process.env,LEAN_BRIDGE_OWNER_OBSERVATIONS: join(root,"observations")}});
	const row=JSON.parse(await readFile(join(root,"observations",tree+".json")));
	assert.deepEqual(row,{author: sha256(join(root,"author")),output: sha256(join(root,"producer")),tree,binding,cache: {policy: "off",directory: null},targets: ["c","cpp"]});
});

test("all eight builds use the SDK's source tree and binding with distinct author and output directories",async()=>{
	const ref=JSON.parse(await readFile(new URL("../../docs/evidence/candidate-226b7fe8/owned-native-pair-first-sites.json",import.meta.url)));
	const sites=ref.sites.rows.map(({tree,binding})=>({tree,binding})),results={first: {sites},second: {sites}};
	const entry=(pass,{tree,binding})=>({tree,binding,cache: {policy: "off",directory: null},targets: ["c","cpp"],author: sha256(pass+tree+"author"),output: sha256(pass+tree+"release")});
	const builds=Object.fromEntries(["first","second"].map(pass=>[pass,Object.fromEntries(sites.map(s=>[s.tree,entry(pass,s)]))])),key=sites[0].tree;
	checkOwnerBuildRoots(builds,results);
	for(const change of [
		v=>{v.second[key].output=v.first[key].output;}
		, v=>{v.first[key].binding=sites[1].binding;}
		, v=>{v.first[key].cache.policy="use";}
		, v=>{delete v.first[key];}
	]) {const bad=structuredClone(builds);change(bad);assert.throws(()=>checkOwnerBuildRoots(bad,results));}
});

test("ownership acceptance rejects a stale provider, missing SDK interface, missing sanitizer, or dropped stage",()=>{
	const row={component: "libcomponent_test.so",prefix: "demo-1.0.0-cpp",sanitize: true};
	const libs=["libowned_checked_records.so",row.component,"liblean_bridge_native.so","libleanshared.so"];
	const names=["ownership-pkg","ownership-config","ownership-asan"],ids=Object.fromEntries(names.map(n=>[n,sha256(n)]));
	const files=Object.fromEntries(libs.map(n=>["lib/"+n,{sha256: sha256(n)}]));
	const stage=prefix=>Object.fromEntries(names.map(n=>[n,Object.fromEntries(libs.map(l=>[l,{file: prefix+"/lib/"+l,sha256: sha256(l)}]))]));
	const valid={manifest: {files},deployment: {binaries: ids,stages: {installed: stage(row.prefix),moved: stage("moved sdk"),reoccupied: stage("moved sdk")}}};
	checkOwnerMove(valid,row);
	for(const edit of [
		x=>{x.deployment.stages.reoccupied["ownership-pkg"][row.component].file=row.prefix+"/lib/"+row.component;}
		, x=>{delete x.deployment.stages.installed["ownership-config"];}
		, x=>{delete x.deployment.binaries["ownership-asan"];}
		, x=>{delete x.deployment.stages.reoccupied;}
		, x=>{x.manifest.files["lib/libleanshared.so"].sha256=sha256("wrong");}
	]){
		const broken=structuredClone(valid);edit(broken);assert.throws(()=>checkOwnerMove(broken,row));
	}
});
