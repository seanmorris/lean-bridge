/** @file Each suite retains original archives from each of two clean builds on both author routes. */
import assert from "node:assert/strict";
import {mkdir,readFile,realpath} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {perlFinArchives} from "./lib/candidate-perl-direct-fin.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {perlPacketInputs,perlPacketPins,perlPacketSites} from "./lib/candidate-perl-packet-fields.mjs";
import {perlPacketClient,runPerlPacketClient} from "./lib/candidate-perl-packet-clients.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {capturePacketBuild,earlierPerlPackets,checkRepairedPacketPair,repairedPacketSources} from "./lib/repaired-perl-packet-builds.mjs";
const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest);const product=managedSignatureRevision(rest);
const repair=rest.length>0,old=repair?await earlierPerlPackets():null,roots=new Set();
const preflight=dest==="--preflight";
if(!preflight)
{
	assert.equal(process.env.GITHUB_ACTIONS,"true");const w=process.env.GITHUB_WORKSPACE;
	assert.equal(await realpath(checkout),await realpath(join(w,"candidate")));assert.equal(resolve(dest),join(w,"perl-packet-fields"));await mkdir(dest);
}
const failures=[];
for(const suite of Object.keys(perlPacketPins))
{
	const inputs=await perlPacketInputs(checkout,suite,product),pins=perlPacketPins[suite];let commands;
	const sources=repair?repairedPacketSources(old.records[suite]["ordinary-source"].group.sources):null;
	if(repair)assert.deepEqual(inputs.sources,sources);
	const environment=async(base,load)=>{
		const {checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");
		commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
		return {...base,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands)),LEAN_BRIDGE_CORPUS_PERL: commands[perlProofConfigs[0]]};
	};
	try
	{
		await runDirectFinHosts(checkout,preflight?dest:join(dest,suite),{
			product
			, captureBuild: capturePacketBuild
			, name: "CPAN "+suite
			, kind: "packet fields"
			, hosts: {perl: {target: "cpan"}}
			, settings: inputs.settings
			, sources: repair?sha256(canonicalJson(sources)):pins.sources
			, reviewSha: pins.review
			, trees: pins.trees
			, inputs: async()=>inputs
			, configure: (_cwd,root,route)=>inputs.configure(root,route)
			, checkDeclarations: ir=>perlPacketSites(suite,ir)
			, checkModel: m=>perlPacketSites(suite,m.bindingIr)
			, archives: perlFinArchives
			, environment
			, tools: async()=>({executables: Object.fromEntries(await Promise.all(Object.entries(commands).map(async([k,p])=>[k,sha256(await readFile(p))])))})
			, run: o=>runPerlPacketClient(o,suite,commands,inputs)
			, observed: (_profile,c)=>perlPacketClient(suite,c,inputs)
			, collectClientFailures: true
			, retainSecond: !repair});
		if(repair&&!preflight)for(const route of ["ordinary-source","reviewed-ir"])
		{
			const dir=join(dest,suite,route),read=async f=>JSON.parse(await readFile(join(dir,f)));
			const trials=await Promise.all(["first","second"].map(p=>read(p+"/trial.json")));
			checkRepairedPacketPair(suite,route,old.records[suite][route],await read("group.json"),trials,inputs,await read("first/lean-bridge.exports.json"),roots,process.env.GITHUB_SHA);
			assert.deepEqual(await read("first/lean-bridge.exports.json"),await read("second/lean-bridge.exports.json"));
		}
	}catch(e)
	{failures.push(suite);console.error(suite+": "+(e.stack??e));}
}
assert.deepEqual(failures,[],"Not all CPAN packet suites qualified");
if(repair&&!preflight)assert.equal(roots.size,24);
