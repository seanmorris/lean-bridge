/** @file Resume just the missing deployment check. Never relabel the original failed job or rebuild its SDKs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {componentProducer,originalComponentUpload} from "./lib/successor-component-original.mjs";
import {checkComponentOracle} from "./lib/successor-component-oracle.mjs";
import {corpusLibraries,corpusCases} from "../tests/fixtures/type-corpus/cases.mjs";
import {validateCorpusObservation} from "../tests/helpers/type-corpus.mjs";
import {validatePhpEvidence} from "../tests/helpers/type-corpus-php.mjs";

const [lib,route,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const {artifact,identity}=originalComponentUpload(lib,route);
await withBoundedCandidateArchive(artifact,null,220,async root=>{
	assert.equal(sha256(await readFile(join(root,"comparison.json"))),identity.comparison);
	const {expected}=await checkComponentOracle(root,lib,route,componentProducer);
	const [php]=JSON.parse(await readFile(join(root,"runs.json"))),l=corpusLibraries.find(x=>x.id===lib);
	validatePhpEvidence(php,l,obs=>validateCorpusObservation(l,corpusCases(l),php.oracle,obs));
	console.log(lib,route,"authenticated original package pair and",expected.results.length,"runtime cases");
	if(out==="--inspect")return;
	const dest=join(root,"deployment.json");
	execFileSync(process.execPath,[fileURLToPath(new URL("./check-successor-component-sdk.mjs",import.meta.url)),lib,route,root,dest,componentProducer],{stdio: "inherit"});
	const deployment=JSON.parse(await readFile(dest));assert.equal(deployment.producer,componentProducer);
	await writeFile(resolve(out),canonicalJson({original: identity,deployment}),{flag: "wx"});
});
