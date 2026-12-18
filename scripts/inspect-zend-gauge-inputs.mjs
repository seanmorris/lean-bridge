/** @file Capture actual full standalone PHP Gauge source/configuration/dependency inputs without invoking Lean or a native compiler. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendGaugeInputs,zendGaugeAuthors} from "./lib/candidate-zend-gauge-inputs.mjs";
const [mode,checkout,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&destination&&!extra.length);const cwd=await realpath(checkout),inputs=await zendGaugeInputs(cwd,repair?workshopPackageProduct:corpusCandidate),authors={};for(const route of zendGaugeAuthors)
{
	const p=await inputs.prepare(route);try
	{
		const files={};for(const path of await nativeArtifactPaths(p.projectRoot))files[path]=sha256(await readFile(join(p.projectRoot,path)));authors[route]={tree: p.inventory.sourceTreeSha256,configuration: sha256(canonicalJson(p.configuration)),config: p.configuration,snapshot: p.lakeSnapshot.sha256,review: route==="reviewed"?sha256(inputs.reviewRaw):null,files};
	}finally
	{await p.cleanup();}
}const v={product: inputs.product,codeTree: inputs.codeTree,sources: inputs.sources,review: sha256(inputs.reviewRaw),authors},raw=canonicalJson(v);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Captured full original Gauge/Workshop and Sidekick inputs "+sha256(raw));
