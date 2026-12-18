/** @file A sibling job, a missing trial, or an extra consumer dependency is not successor field evidence. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {jvmConsumerPom} from "./helpers/type-corpus-jvm-tools.mjs";
import {lockedMavenRecord,readMavenLock} from "../scripts/lib/candidate-jvm-maven-prerequisites.mjs";
import {checkCandidateTrialOrigin} from "../scripts/lib/candidate-trial-origin.mjs";
import {checkComponentOnlyMavenCaller} from "../scripts/lib/successor-jvm-component-pom.mjs";
import {successorJvmFieldOrder,successorJvmFieldSpec as spec} from "../scripts/lib/successor-jvm-field-origin.mjs";

const hash=n=>sha256(String(n)),collections=["collections first started","collections second started","jvm-collections checked: "+hash(0)];
const packets=["aliases","variants"].flatMap((s,i)=>["first","second"].flatMap(p=>["packet/"+p+": installed "+s+" callers","packet/"+p+" verified "+hash(i+1)]).concat("jvm-packet-"+s+" checked: "+hash(i+3)));
const events=[...collections,...packets];

test("both clean collections builds must finish before the two independent packet suites",()=>{
	assert.deepEqual(successorJvmFieldOrder(events).comparison,{collections: hash(0),aliases: hash(3),variants: hash(4)});
	for(const wrong of [events.slice(1),[collections[1],collections[0],...events.slice(2)],[...packets,...collections],[...events,collections[2]],events.filter(e=>e!=="packet/second: installed variants callers")])assert.throws(()=>successorJvmFieldOrder(wrong));
});

test("only seven separate uploads from the selected first-attempt successor worker qualify",()=>{
	const repo={full_name: "seanmorris/lean-bridge"},ids={run: 5,job: 6},stamp="2026-12-12T00:10:00.000Z";
	const run={repository: repo,head_repository: repo,path: ".github/workflows/"+spec.workflow,event: "create",head_branch: spec.tag+spec.verifier,id: ids.run,head_sha: spec.verifier,run_attempt: 1,status: "completed",conclusion: "success"};
	const job={id: ids.job,run_id: run.id,head_sha: spec.verifier,run_attempt: 1,status: "completed",conclusion: "success",name: spec.title,labels: ["ubuntu-24.04"],steps: spec.steps.map(name=>({name,conclusion: "success"})),started_at: "2026-12-12T00:00:00Z",completed_at: "2026-12-12T01:00:00Z"};
	const uploads=Object.values(spec.uploads).map(([prefix],i)=>({id: i+10,name: prefix+spec.verifier,expired: false,workflow_run: {id: ids.run,head_sha: spec.verifier},size_in_bytes: 100+i,digest: "sha256:"+hash(20+i),created_at: stamp}));
	const lines=[...events,...uploads.flatMap(a=>["SHA256 digest of uploaded artifact is "+a.digest.slice(7),"Artifact "+a.name+" has been successfully uploaded! Final size is "+a.size_in_bytes+" bytes. Artifact ID is "+a.id])];
	const log=Buffer.from(lines.map(e=>stamp+" "+e).join("\n"));
	const check=(r,j,as)=>checkCandidateTrialOrigin(spec,ids,r,j,as,log);
	assert.equal(Object.keys(check(run,job,uploads).uploads).length,7);
	assert.throws(()=>check({...run,head_branch: "ci/vo1224-jvm-packets/"+spec.verifier},job,uploads));
	assert.throws(()=>check(run,{...job,run_attempt: 2},uploads));
	assert.throws(()=>check(run,job,uploads.slice(1)));
	assert.throws(()=>check(run,job,[{...uploads[0],digest: uploads[1].digest},...uploads.slice(1)]));
	assert.throws(()=>check(run,{...job,steps: job.steps.filter(s=>s.name!=="Execute both clean collections builds")},uploads));
});

test("a project requesting just its component must automatically resolve both matching runtime JARs",async()=>{
	const dependencies=lockedMavenRecord(await readMavenLock());
	const paths=["org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar","org/jetbrains/annotations/13.0/annotations-13.0.jar"];
	const closure=Object.fromEntries(paths.map(p=>["dependencies/"+p.split("/").at(-1),dependencies.files[p]]));
	for(const suite of ["collections","aliases","variants"])
	{
		const pom=jvmConsumerPom({name: "org.leanbridge:"+suite,version: "1.0.0"});
		const jvm={dependencies,projectSourceSha256: sha256(pom),resolvedDependencies: paths.map(mavenPath=>({mavenPath,sha256: dependencies.files[mavenPath].sha256}))};
		checkComponentOnlyMavenCaller(jvm,suite,pom,closure);
		const manual=pom.replace("</dependencies>","<dependency>kotlin-stdlib</dependency></dependencies>");
		assert.throws(()=>checkComponentOnlyMavenCaller({...jvm,projectSourceSha256: sha256(manual)},suite,manual,closure));
		assert.throws(()=>checkComponentOnlyMavenCaller({...jvm,resolvedDependencies: jvm.resolvedDependencies.slice(0,1)},suite,pom,closure));
		assert.throws(()=>checkComponentOnlyMavenCaller({...jvm,dependencies: {...dependencies,files: {...dependencies.files,"org/leanbridge/cached.jar": {}}}},suite,pom,closure));
		assert.throws(()=>checkComponentOnlyMavenCaller(jvm,suite,pom,{}));
	}
});
