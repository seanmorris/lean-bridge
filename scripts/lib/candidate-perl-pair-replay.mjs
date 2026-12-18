/** @file Recheck the producer's complete chronology and independently bind each public call to the three installed packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkProofPerlTrace} from "./candidate-perl-proof-install-check.mjs";
import {perlPairTrees,perlPairBindings} from "./candidate-perl-pair-project.mjs";
import {checkPerlPairClient,pairRoles,pairOrders} from "./candidate-perl-pair-client.mjs";

const hash=v=>sha256(canonicalJson(v)),keys=(obj,want)=>assert.deepEqual(Object.keys(obj).sort(),[...want].sort());
const sha=v=>assert.match(v,/^[a-f0-9]{64}$/u),passes=["first","second"];
export const primaryPairRoutes=["ordinary-source","reviewed-ir"],pairRoutes=[...primaryPairRoutes,"peer"];
const calls=pairOrders.flatMap(order=>["installed.pl","failures.pl"].map(client=>({order,client})));
export const perlPairProducer={tag: "perl-pair"
	, workflow: "candidate-perl-pair.yml"
	, run: 48435582984
	, job: 148773395475
	, verifier: "6bef5679bada764bd79d5e1d7b616c819a13142a"
	, title: "Install Gauge and Inspector field callers on four Perl ABIs"
	, execution: "Build both author routes twice and run relocated CPAN field callers"
	, setup: ["Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable inputs and install pinned Lean"
		, "Restore the four CPAN interpreters at their original absolute prefix"
		, "Verify or build four version and threading combinations"]};

/**
 * Bind each row to its original ordered GitHub Actions event before parsing raw trials.
 *
 * @param c - Producer's canonical comparison.
 * @param sources - Independent hashes of the frozen inputs.
 * @param history - Reviewed author, caller and historical receipt identities.
 * @param events - Timestamp-stripped original job events, in order.
 */
export function checkPairControl(c,sources,history,events)
{
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.sources,c.history],[1,corpusCandidate,perlPairProducer.verifier,sources,history]);
	keys(c.tools,perlProofConfigs);Object.values(c.tools).forEach(sha);assert.equal(new Set(Object.values(c.tools)).size,4);
	assert.deepEqual(c.trials.map(t=>t.pass),passes);assert.deepEqual(c.trials[0].facts,c.trials[1].facts);
	const rows=[],expected=[],matrix=perlProofConfigs.flatMap(k=>perlProofModes.map(m=>[k,m]));
	for(const {pass,facts,installs} of c.trials)
	{
		keys(facts,pairRoutes);keys(installs,primaryPairRoutes);
		assert.equal(new Set(pairRoutes.map(r=>facts[r].packs.component.archive)).size,3);
		for(const route of pairRoutes)
		{
			const f=facts[route];assert.deepEqual([f.tree,f.binding],[perlPairTrees[route],perlPairBindings[route]]);
			assert.deepEqual(f.packs.runtime,facts.peer.packs.runtime);
			assert.equal(f.packs.component.module,route==="peer"?"LeanBridge::Inspector":"LeanBridge::Gauge");
			expected.push(pass+"/"+route+" verified CPAN pair handoff "+hash(f));
		}
		for(const route of primaryPairRoutes)
		{
			assert.deepEqual(installs[route].map(x=>[x.configuration,x.mode]),matrix);
			for(const row of installs[route])
			{
				const loc=[pass,route,row.configuration,row.mode].join("/");
				rows.push({loc,pass,route,row});expected.push(loc+" CPAN pair callers passed before and after relocation "+hash(row));
			}
		}
	}
	expected.push("Verified both CPAN host field builds and original callers "+hash(c));
	assert.deepEqual(events.filter(l=>/^(?:first|second)\/|^Verified both CPAN host field builds/u.test(l)),expected);
	return rows;
}

/**
 * Inputs come from reopened archives and frozen caller source, not the recorded install.
 *
 * @param row - One measured installation and its calls before and after relocation.
 * @param traces - The three original receipts and observed payload traces.
 * @param files - Hashes and sizes of files in the installed prefix.
 * @param root0 - Expectations outside this recorded installation.
 * @param root0.configuration - Required Perl version and threading.
 * @param root0.mode - Prebuilt-only or XS-only install policy.
 * @param root0.executable - Digest of the independently identified interpreter.
 * @param root0.packages - Manifests and loader bytes from the verified archives.
 * @param root0.clients - Original application source bytes.
 */
export function checkPairInstall(row,traces,files,{configuration,mode,executable,packages,clients})
{
	assert.ok(perlProofConfigs.includes(configuration)&&perlProofModes.includes(mode));sha(executable);
	assert.deepEqual([row.configuration,row.mode,row.interpreter.configuration,row.interpreter.executableSha256],
		[configuration,mode,configuration,executable]);
	const {identity}=row.interpreter;assertCheckedRecordPerlIdentity(configuration,identity);
	assert.match(identity.archname,/^[A-Za-z0-9_-]+$/u);
	const base="lib/perl5/"+identity.archname+"/";
	assert.equal(row.files,hash(files));keys(traces,pairRoles);keys(row.evidence,pairRoles);keys(packages,pairRoles);
	for(const role of pairRoles)
	{
		const {manifest,archive,loader}=packages[role],{installation,trace}=traces[role];
		sha(archive);assert.equal(manifest.module,"LeanBridge::"+role);
		const receipt=base+"LeanBridge/"+role+"/install-receipt.json";
		assert.ok(Object.hasOwn(files,receipt),"missing receipt for "+configuration+" "+role);
		if(role==="Runtime")assert.equal(loader,undefined);else assert.ok(Buffer.isBuffer(loader));
		checkProofPerlTrace({manifest,installation,trace,files,identity,mode,pairLoader: loader});
		assert.deepEqual(row.evidence[role],{archive,operation: trace.operation,receipt: hash(installation),trace: hash(trace),xs: installation.outputSha256});
	}
	assert.deepEqual(row.cold,row.relocated);assert.equal(row.cold.length,calls.length);
	return row.cold.map((r,i)=>{
		const {client,order}=calls[i];keys(r,["client","order","loaded","output","source"]);checkPerlPairClient(r,client,order,identity.archname,files);
		assert.equal(r.source,sha256(clients[client]));
		return {client,order,output: r.output,source: r.source};
	});
}
