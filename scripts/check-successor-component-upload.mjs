/** @file Check an original successor Composer/WIT upload without executing binaries from the remote job. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCases,corpusLibraries} from "../tests/fixtures/type-corpus/cases.mjs";
import {validateCorpusObservation} from "../tests/helpers/type-corpus.mjs";
import {validatePhpEvidence} from "../tests/helpers/type-corpus-php.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {oracleLibraries,oracleRoutes} from "./lib/candidate-oracle-handoff.mjs";
import {oracleSelectionExpectations} from "./lib/candidate-component-oracle-cells.mjs";
import {checkComponentOracle,checkComponentDeployment,componentProduct} from "./lib/successor-component-oracle.mjs";

const [id,lib,route,dest,saved,...extra]=process.argv.slice(2);
assert.ok(/^\d+$/u.test(id)&&Number.isSafeInteger(Number(id))&&oracleLibraries.includes(lib)&&oracleRoutes.includes(route)&&dest&&!extra.length);
const verifier="3f1d9828cb21d6d1a34265362e6bce90501e9110",tag="ci/vo1224-successor-component-oracle/"+verifier,repo="seanmorris/lean-bridge",api=s=>JSON.parse(corpusApi(s));
const only=xs=>{assert.equal(xs.length,1);return xs[0];},run=api("runs/"+id);
assert.deepEqual([run.id,run.run_attempt,run.event,run.head_branch,run.head_sha,run.path],[Number(id),1,"create",tag,verifier,".github/workflows/successor-component-oracle.yml"]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
const job=only(api("runs/"+id+"/attempts/1/jobs?per_page=100").jobs.filter(j=>j.name===lib+" / "+route+" – public Composer and Wasmtime callers"));
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion],[run.id,verifier,"completed","success"]);
for(const name of ["Build both exact packages twice and run the public Composer and Wasmtime callers","Retain original packages, both receipts and three deployment observations"])
	assert.equal(only(job.steps.filter(s=>s.name===name)).conclusion,"success");
const a=api("artifacts/"+only(api("runs/"+id+"/artifacts?per_page=100").artifacts.filter(a=>a.name==="component-"+lib+"-"+route+"-"+componentProduct)).id);
assert.deepEqual([a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[false,run.id,verifier,tag,run.repository.id,run.repository.id]);
const checked=await withBoundedCandidateArchive(a,saved,220,async root=>{
	const q=await checkComponentOracle(root,lib,route,verifier),bytes=await readFile(join(root,"deployment.json")),d=JSON.parse(bytes);
	checkComponentDeployment(q,d,{verifier,lib,route});
	const l=corpusLibraries.find(x=>x.id===lib),runs=JSON.parse(await readFile(join(root,"runs.json"))),[php]=runs;
	validatePhpEvidence(php,l,obs=>validateCorpusObservation(l,corpusCases(l),php.oracle,obs));
	const positions=[...oracleSelectionExpectations(l).positive].map(s=>{
		const [host,shape,pos]=s.split("/");return [host,shape,route,pos].join("/");
	}).sort();
	assert.deepEqual(positions.filter(x=>x.startsWith("wit-wasi/")),q.positions);
	return {copy: q.copy,oracle: q.oracle,deployment: sha256(bytes),caller: d.caller,binary: d.binary,stages: d.stages,refusals: q.refusals,observedWitPositions: q.positions,observedPositions: positions};
});
const hosted={run: run.id,attempt: 1,job: job.id,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
await writeFile(resolve(dest),canonicalJson({product: componentProduct,verifier,lib,route,hosted,...checked}),{flag: "wx"});
console.log(lib+"/"+route+": checked both archived targets and all three Wasmtime deployments; "+checked.observedWitPositions.length+" positive WIT positions");
