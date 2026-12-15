/** @file Preserve the complete original ten-export Ticket author, independent review and unchanged resource callback application. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {ticketTrees} from "./candidate-zend-ticket-reports.mjs";
export const zendTicketRoutes=["ordinary","reviewed"];
export const zendTicketReference="07d5d44f6ea7d81d8ed9903abaf6f48b0c23ef95d873098787db83128c698c00";
/** Read the complete accepted historical receipt without inventing a historical compiler return. */
export function zendTicketHistory()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/zend-ticket.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),zendTicketReference);assert.equal(raw.toString(),canonicalJson(v));return v;
}
/**
 * Recover both original author contracts using immutable SDK helpers and pure dependency capture, never a local compiler.
 *
 * @param cwd - Actual current directory and clean immutable SDK checkout.
 * @param product - Explicit original or repaired compiler revision.
 */
export async function zendTicketInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 16<<20}),load=p=>import(pathToFileURL(join(cwd,p))),history=zendTicketHistory(),sources={};assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const fixture="tests/fixtures/onboarding/leased-closure-fields/",paths=[...git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n"),..."staged-quote-project owned-aggregate-fixture type-corpus-reviewed-ir lake-workspace".split(" ").map(n=>"tests/helpers/"+n+".mjs"),"tests/fixtures/structured-types/tariff-staged-contract.json","tests/fixtures/structured-types/exchange-ticket.lean"];
	for(const path of paths)
	{const raw=git("show","HEAD:"+path);assert.deepEqual(raw,await readFile(join(cwd,path)),path);sources[path]=sha256(raw);}const clients={};for(const [name,pin]of [["consumer.php",history.caller],["installed.mjs",history.driver]])
	{const raw=await readFile(new URL("../../tests/fixtures/candidate-zend-ticket/"+name,import.meta.url));assert.equal(sha256(raw),pin);clients[name]=raw;sources["verifier:"+name]=pin;}const frontend="tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs",node=git("show","HEAD:"+frontend);assert.deepEqual(node,await readFile(join(cwd,frontend)));assert.equal(sha256(node),"53e707c60e849803a4edfdebed16befaebdf7cf24365dc874dafb1d86940c1e6");clients["node.mjs"]=node;sources[frontend]=sha256(node);
	const codeTree=sha256(git("ls-tree","-r","HEAD","--","src","schema","config","tests/helpers","tests/fixtures/onboarding/leased-closure-fields","tests/fixtures/structured-types","scripts/bootstrap-php-wasm-ci.sh","package-lock.json","LICENSE")),{prepareStagedQuoteProject,checkTicketExchangePositions}=await load("tests/helpers/staged-quote-project.mjs"),{leasedClosureFieldReviewedIr}=await load("tests/helpers/owned-aggregate-fixture.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await load("src/build/lake-dependency-snapshot.mjs"),review=leasedClosureFieldReviewedIr({staged: true,ticketExchange: true}),reviewRaw=canonicalJson(review);checkTicketExchangePositions(review);assert.equal(sha256(reviewRaw),history.routes.reviewed.review);
	/**
	 * Preserve all ten exports, the exact review filename and the actual Lake snapshot object for the compiler.
	 *
	 * @param route - Original ordinary source or independently reviewed IR.
	 */
	async function prepare(route)
	{
		assert.ok(zendTicketRoutes.includes(route));const temporary=await mkdtemp(join(tmpdir(),"lb-zend-ticket-author-"));try
		{
			const projectRoot=join(temporary,"author");await prepareStagedQuoteProject(projectRoot,route,"php-wasm",{ticketExchange: true});const configuration=JSON.parse(await readFile(join(projectRoot,"lean-bridge.exports.json"))),inventory=await inspectLeanProject(projectRoot),lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(inventory.sourceTreeSha256,ticketTrees[route]);assert.equal(inventory.sourceTreeSha256,history.routes[route].tree);assert.equal(sha256(await readFile(join(projectRoot,"Owned.lean"))),history.routes[route].source);if(route==="reviewed")assert.deepEqual(await readFile(join(projectRoot,"api.binding-ir.json")),Buffer.from(reviewRaw));return {temporary,projectRoot,configuration,inventory,lakeSnapshot,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(error)
		{await rm(temporary,{recursive: true});throw error;}
	}return {product,load,history,sources,codeTree,review,reviewRaw,clients,prepare,checkPositions: checkTicketExchangePositions};
}
