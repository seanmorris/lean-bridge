/** @file Qualify only the actual four object crossings witnessed in each installed Workshop application. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {workshopTrees} from "./candidate-workshop-handoff.mjs";
import {checkWorkshopObjectsBrowser,workshopFiles,workshopPlacements,workshopReview} from "./candidate-workshop-objects.mjs";
import {checkExchangeNpmClient} from "./successor-npm-exchange-clients.mjs";
import {workshopNamedVerifier} from "./successor-workshop-origin.mjs";

const digest=x=>assert.match(x,/^[a-f0-9]{64}$/u),pkg="@lean-bridge/workshop-host-example";
/**
 * Require both original builds and two fresh installations from each author route. The outer
 * admission gate pins the hosted run, ZIP and reconstructed receipt rather than trusting report labels.
 *
 * @param r - Authenticated original and independently reconstructed consumer installations.
 */
export function workshopInstalledPositions(r)
{
	const {named,rows,hosted,toolchain}=r,keys=[],routes=["ordinary","reviewed"];
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,named.schemaVersion,named.product,named.verifier,named.comparison],[1,"successor-installed-by-name-npm-workshop-objects",workshopPackageProduct,1,workshopPackageProduct,r.verifier,r.comparison]);
	assert.equal(r.verifier,workshopNamedVerifier);digest(r.log);digest(r.comparison);digest(toolchain.compiler);
	assert.equal(r.packedAuthorCli,"42bf3acc08ad45ffbff5ff47d86b23fc64fe5f09911354d8d9d2a844ae2e28a4");
	assert.ok([hosted.run,hosted.job,hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0));assert.ok(hosted.bytes<=64*2**20);
	assert.deepEqual([hosted.attempt,hosted.conclusion],[1,"success"]);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.equal(sha256(canonicalJson(r.sources)),"8334fbc9344629c168ca14c78ca1e965a24b8c9d49aa59aa59d39a3d2bc706b8");
	assert.deepEqual(named.sourceHashes,Object.fromEntries(Object.entries(workshopFiles).map(([key,value])=>[key,r.sources[value]])));
	assert.equal(named.plainEntry,"52cacc8413e4a710fea197f34944dc298eab013787925aeee5f864a99d532a60");
	assert.deepEqual(rows.map(v=>v.route),routes);assert.deepEqual(named.rows.map(v=>[v.route,v.pass]),routes.flatMap(route=>["first","second"].map(pass=>[route,pass])));
	for(const [i,row] of rows.entries())
	{
		const {route,replay,react,engines,sdk,observations,...facts}=row;
		assert.deepEqual([facts.sourceTree,facts.review],[workshopTrees[route],route==="ordinary"?null:workshopReview]);
		assert.deepEqual(facts.contract,{hostObject: "host:meter.Box",callback: "bridge:Retained_host3_Box_to_host3_Box",placements: workshopPlacements});
		for(const k of ["receipt","binding","component","runtime","runtimeIdentity","identity","core","main","compiler","publicIr","declarations"])digest(facts[k]);digest(sdk);digest(observations);
		assert.deepEqual(Object.keys(engines).sort(),["chromium","firefox","webkit"]);
		for(const {version,observations: result} of Object.values(engines))
		{assert.match(version,/^\d+(?:\.\d+)+$/u);checkWorkshopObjectsBrowser(result);}
		assert.equal(replay.relocated,true);digest(replay.emitted);assert.deepEqual([replay.node,replay.typed],[engines.chromium.observations.page,engines.chromium.observations.page]);
		const pair=named.rows.slice(i*2,i*2+2);assert.deepEqual(pair[0].named,pair[1].named);
		for(const pass of pair)
		{
			assert.deepEqual(pass.facts,facts);assert.equal(pass.observed,observations);
			checkExchangeNpmClient(pass.named,{facts,node: replay,react,pkg,report: {sourceHashes: named.sourceHashes,installedBytes: [facts.core,facts.main].sort()},engines,plainEntry: named.plainEntry,reactEntry: "object-react.mjs"});
		}
		for(const p of npmContractProfiles)for(const site of workshopPlacements)keys.push([p,"host-object",route==="ordinary"?"ordinary-source":"reviewed-ir",site.split("/")[1]].join("/"));
	}
	for(const k of ["sourceTree","component","receipt","identity","core"])assert.notEqual(rows[0][k],rows[1][k],k);
	for(const k of ["runtime","main","runtimeIdentity","sdk"])assert.equal(rows[0][k],rows[1][k],k);
	assert.equal(new Set(keys).size,40);return keys.sort();
}
