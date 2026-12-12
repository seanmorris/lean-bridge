/** @file Exercise the downstream installer against a frozen, previously verified original. Not successor evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {runDependentConsumers} from "./lib/candidate-dependent-install.mjs";
import {npmContractArchive,npmContractSuites} from "./lib/candidate-npm-contracts.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {replayNamedSignatureConsumers} from "./lib/successor-npm-signature-replay.mjs";

const [checkout,suite,mode,...extra]=process.argv.slice(2);
assert.ok(["direct-dependent","specializations","fin-callbacks",...Object.keys(npmContractSuites)].includes(suite));
assert.ok(!extra.length&&[undefined,"--with-browsers"].includes(mode));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),successorNpmProduct);
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
if(mode)assert.equal(process.env.LEAN_BRIDGE_TYPE_CORPUS_BROWSERS,"chromium,firefox,webkit");
const load=p=>import(pathToFileURL(join(cwd,p)).href),lock=JSON.parse(git("show",successorNpmProduct+":package-lock.json"));
const control=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/npm-"+suite+".json",import.meta.url)));
assert.equal(control.candidate,corpusCandidate);
const h=control.hosted,route="ordinary-source",cfg=npmContractSuites[suite];
const contractCaller=cfg?git("show",corpusCandidate+":tests/fixtures/"+cfg.caller).toString():undefined;
await withBoundedCandidateArchive({id: h.upload,size_in_bytes: h.bytes,digest: h.digest},null,100,async root=>{
	const handoff=join(root,suite==="host-null"?"first/npm/ordinary-source":suite==="optional-parameter"?"ordinary/records/handoff":"ordinary-source/first/handoff");
	const facts=await npmContractArchive(handoff,suite,contractCaller,route);
	assert.equal(facts.receipt,(control.rows??control.routes).find(r=>(r.route??r.path)===route).receipt);
	const scratch=await mkdtemp(join(tmpdir(),"lb-signature-control-"));
	try
	{
		const options={
			handoff,scratch,load,route,facts,lock,nodeOnly: !mode
			, specialized: suite==="specializations",fin: suite==="fin-callbacks"
			, contractSuite: cfg?suite:undefined,contractCaller
		};
		const consumers=await runDependentConsumers(options);
		if(mode)
		{
			const replay=await mkdtemp(join(scratch,"independent-"));
			await replayNamedSignatureConsumers({...options,scratch: replay},consumers);
		}
		for(const [name,profile] of Object.entries(consumers.profiles))
		{
			const {direct,packages}=profile.resolved;
			assert.ok(packages["@lean-bridge/runtime"]&&!direct["@lean-bridge/runtime"]);
			if(name==="browser-react")assert.ok(direct.react&&direct["react-dom"]&&!direct.scheduler&&packages.scheduler);
			console.log("Frozen control:",suite,name,Object.keys(direct),"->",Object.keys(packages),profile.phases?.length??0,"browser phases");
		}
	}
	finally
	{await rm(scratch,{recursive: true});}
});
