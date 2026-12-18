/** @file Build and install the 18-export recursive CPAN release on both author routes and four Perl ABIs. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join,resolve} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {perlFinArchives} from "./lib/candidate-perl-direct-fin.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {checkEnvelope,envelopeModel} from "./lib/candidate-recursive-envelope.mjs";
import {configurePerlEnvelope,perlEnvelopeInputs,perlEnvelopePins as pins,perlEnvelopeTargets} from "./lib/candidate-perl-envelope.mjs";
import {perlEnvelopeClient,runPerlEnvelopeClient} from "./lib/candidate-perl-envelope-clients.mjs";
const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest&&!rest.length);
if(dest!=="--preflight")
{assert.equal(process.env.GITHUB_ACTIONS,"true");const w=process.env.GITHUB_WORKSPACE;
	assert.equal(await realpath(checkout),await realpath(join(w,"candidate")));assert.equal(resolve(dest),join(w,"perl-envelope"));}
const inputs=await perlEnvelopeInputs(checkout);let commands;
const environment=async(base,load)=>{
	const {checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");
	commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
	return {...base,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands)),LEAN_BRIDGE_CORPUS_PERL: commands[perlProofConfigs[0]]};
};
await runDirectFinHosts(checkout,dest,{
	name: "CPAN"
	, kind: "recursive Envelope.tree"
	, hosts: {perl: {target: "cpan"}}
	, settings: perlEnvelopeTargets
	, sources: pins.sources
	, reviewSha: pins.review
	, trees: pins.trees
	, inputs: async()=>inputs
	, configure: configurePerlEnvelope
	, checkDeclarations: checkEnvelope
	, checkModel: envelopeModel
	, archives: perlFinArchives
	, environment
	, tools: async()=>({executables: Object.fromEntries(await Promise.all(Object.entries(commands).map(async([k,p])=>[k,sha256(await readFile(p))])))})
	, run: o=>runPerlEnvelopeClient(o,commands,inputs)
	, observed: (_h,c)=>perlEnvelopeClient(c,inputs)
	, collectClientFailures: true
	, retainSecond: true});
