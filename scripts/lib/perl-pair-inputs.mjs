/** @file Reconstruct the actual Gauge/Inspector authors and unchanged application inputs without running Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {perlPairHistory,perlPairReview,perlPairTrees,stagePerlPairProject} from "./candidate-perl-pair-project.mjs";
import {pairRoutes} from "./candidate-perl-pair-replay.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Authenticate real checkout bytes, historical identities and every complete author tree.
 *
 * @param cwd - Immutable original or repaired checkout, also the current directory.
 * @param product - Expected immutable compiler commit.
 * @param reference - Independently source-pinned original input/contract identities.
 */
export async function perlPairInputs(cwd,product,reference)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const sources={},raw=new Map(),expected=reference.sourceFiles;for(const [path,wanted]of Object.entries(expected))
	{
		if(path.startsWith("verifier:"))continue;const b=git("show",product+":"+path);if(!path.startsWith("docs/evidence/"))assert.deepEqual(await readFile(join(cwd,path)),b);assert.equal(sha256(b),wanted,path);raw.set(path,b);sources[path]=sha256(b);
	}const fixture=name=>readFileSync(new URL("../../tests/fixtures/candidate-perl-pair/"+name,import.meta.url)),review=perlPairReview(fixture("Gauge.binding-ir.json")),clients={"installed-origin.pl": fixture("installed-origin.pl")},get=path=>{assert.ok(raw.has(path),"unreviewed source input: "+path);return raw.get(path);};for(const name of ["installed.pl","failures.pl"])clients[name]=get("tests/fixtures/perl-host-record/"+name);sources["verifier:Gauge.binding-ir.json"]=hash(review);sources["verifier:installed-origin.pl"]=sha256(clients["installed-origin.pl"]);assert.deepEqual(sources,expected);const history=perlPairHistory(get);assert.deepEqual(history,reference.history);assert.equal(hash(sources),"0058b0a8a52e52822365b91868339c65ef97a43b0fba69c22e18a339c7995a8d");const load=path=>import(pathToFileURL(join(cwd,path))),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	/**
	 * Stage one independent complete source/configuration/review selection in a new private directory.
	 *
	 * @param route - Ordinary Gauge, independently reviewed Gauge or its separate Inspector peer.
	 */
	async function prepare(route)
	{
		assert.ok(pairRoutes.includes(route));const temporary=await mkdtemp(join(tmpdir(),"lb-perl-pair-author-"));try
		{
			const projectRoot=join(temporary,"author");await stagePerlPairProject(projectRoot,route,get,route==="reviewed-ir"?review:undefined);assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,perlPairTrees[route]);const configuration=JSON.parse(await readFile(join(projectRoot,"lean-bridge.exports.json")));return {temporary,projectRoot,configuration,cleanup: ()=>rm(temporary,{recursive: true})};
		}catch(e)
		{await rm(temporary,{recursive: true});throw e;}
	}
	for(const route of pairRoutes)
	{const p=await prepare(route);await p.cleanup();}return {sources,history,review,clients,get,load,prepare};
}
