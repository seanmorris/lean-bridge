/** @file Preserve the complete standalone PHP Workshop/Gauge authors, independent Sidekick peer and unchanged public application. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {gaugeReview} from "./candidate-zend-gauge-archive.mjs";
import {zendGaugeKeys} from "./candidate-zend-gauge-cells.mjs";
export const zendGaugeAuthors=["peer","ordinary","reviewed"];
export const zendGaugeReference="a2bc192d109b3bedba82008f2cc5544c4f7487b29ac6350799b1f30be7833196";
/** Read the accepted complete original standalone field receipt, not the copied-profile Envelope contract. */
export function zendGaugeHistory()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/zend-gauge.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),zendGaugeReference);assert.equal(raw.toString(),canonicalJson(v));assert.equal(zendGaugeKeys(v).length,2);return v;
}
/**
 * Recover the exact full original projects using only immutable files and pure snapshot capture; never compile locally.
 *
 * @param cwd - Actual current directory and clean immutable SDK checkout.
 * @param product - Explicit original or repaired compiler revision.
 */
export async function zendGaugeInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 16<<20}),load=p=>import(pathToFileURL(join(cwd,p))),history=zendGaugeHistory(),sources={};assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const fixture="tests/fixtures/ruby-host-meter/",paths=[...git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n"),"tests/helpers/php-wasm-zend-project.mjs","tests/helpers/native-host-import-check.mjs","tests/fixtures/php-host-tasks/Workshop.lean","tests/fixtures/php-host-tasks/lean-bridge.exports.json","tests/fixtures/php-host-members/Workshop.lean","tests/fixtures/php-wasm-task-owner/ZendMembers.lean","tests/fixtures/c-host-closures/Closures.lean","tests/fixtures/dotnet-host-record/Workshop.lean"];for(const path of paths)
	{const raw=git("show","HEAD:"+path);assert.deepEqual(raw,await readFile(join(cwd,path)));sources[path]=sha256(raw);}const reviewRaw=await readFile(new URL("../../tests/fixtures/candidate-zend-gauge/workshop.binding-ir.json",import.meta.url)),review=JSON.parse(reviewRaw);assert.equal(sha256(reviewRaw),gaugeReview);assert.equal(reviewRaw.toString(),canonicalJson(review));sources["verifier:workshop.binding-ir.json"]=gaugeReview;const clients={};for(const [name,pin]of Object.entries(history.independent.applications.ordinary.clients))
	{
		const raw=await readFile(new URL("../../tests/fixtures/candidate-zend-gauge/"+name,import.meta.url));assert.equal(sha256(raw),pin);assert.equal(history.independent.applications.reviewed.clients[name],pin);clients[name]=raw;sources["verifier:"+name]=pin;
	}const codeTree=sha256(git("ls-tree","-r","HEAD","--","src","schemas","config","tests/helpers","poc/lean-link-spike","package-lock.json","LICENSE")),{prepareZendAuthorProject}=await load("tests/helpers/php-wasm-zend-project.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs");
	/**
	 * Preserve the original 16-export Workshop and independent 11-export Sidekick projects with their actual snapshots.
	 *
	 * @param route - Original peer, ordinary Workshop or independently reviewed Workshop.
	 */
	async function prepare(route)
	{
		assert.ok(zendGaugeAuthors.includes(route));const temporary=await mkdtemp(join(tmpdir(),"lb-zend-gauge-author-"));try
		{
			const root=join(temporary,"author");await mkdir(root);const {project,configPath,cfg}=await prepareZendAuthorProject(root,route==="peer"?"sidekick":"workshop",true,true,route!=="peer");if(route==="reviewed")
			{delete cfg.exports;await writeFile(configPath,canonicalJson(cfg));await writeFile(join(project,"workshop.binding-ir.json"),reviewRaw,{flag: "wx"});}const inventory=await inspectLeanProject(project),lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot: project,includeProject: true,allowMissingLock: true});assert.equal(inventory.sourceTreeSha256,history.independent.rows[route].tree);return {temporary,projectRoot: project,configuration: cfg,inventory,lakeSnapshot,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(error)
		{await rm(temporary,{recursive: true});throw error;}
	}return {product,load,history,sources,codeTree,review,reviewRaw,clients,prepare};
}
