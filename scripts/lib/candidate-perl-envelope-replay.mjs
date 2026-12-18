/** @file Authenticate the original two builds without regenerating either release. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {checkPerlTrialRecords} from "./candidate-perl-direct-fin-replay.mjs";
import {openOriginalPerlHandoff} from "./candidate-perl-packet-replay.mjs";
import {envelopeModel} from "./candidate-recursive-envelope.mjs";
import {perlEnvelopePins} from "./candidate-perl-envelope.mjs";
import {perlEnvelopeClient} from "./candidate-perl-envelope-clients.mjs";
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],passes=["first","second"],name="package-set-receipt.json";
export const perlEnvelopeOrigin={run: 48416861157,job: 148707229710};
export const perlEnvelopeSpec={
	verifier: "a0c95106423f842cd314edb77ccc353c702717ff"
	, workflow: "candidate-perl-envelope.yml"
	, tag: "ci/vo1224-perl-envelope/"
	, title: "Install CPAN recursive Envelope fields on all four Perl ABIs"
	, groups: routes
	, start: "clean CPAN build and installed recursive Envelope.tree callers"
	, finish: "Verified CPAN recursive Envelope.tree routes: "
	, uploads: Object.fromEntries(routes.map(r=>[r,["perl-envelope-"+r+"-"+corpusCandidate+"-",256]]))
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable inputs and install pinned Lean"
		, "Verify or build four version and threading combinations"
		, "Run both clean builds with prebuilt and XS-only consumers"
		, ...routes.map(r=>"Retain "+r+" Envelope handoffs and observations")]};
/**
 * Match loaded Perl files to the expected ABI and package digests.
 *
 * @param boundary - Expected module paths for the installed interpreter.
 * @param files - Files supplied to the downstream application.
 * @param digests - Required hashes of the published files.
 * @param arch - Interpreter architecture and ABI directory.
 */
export function checkEnvelopeLoadedFiles(boundary,files,digests,arch)
{
	assert.match(arch,/^[a-z0-9][\w.-]*$/u);
	for(const [role,module] of [["api","Recursive"],["runtime","Runtime"]])
	{
		const path=arch+"/LeanBridge/"+module+".pm";assert.equal(boundary[role],path);
		const f=files["lib/perl5/"+path];assert.ok(f&&Number.isSafeInteger(f.bytes)&&f.bytes>0,path);
		assert.match(digests[role],/^[a-f0-9]{64}$/u);assert.equal(f.sha256,digests[role],path);
	}
}
/**
 * Check an installed Envelope trial against the producer and interpreters.
 *
 * @param dir - Working directory for the selected host.
 * @param t - Recorded trial or its toolchain metadata.
 * @param expected - Expected release or application observations.
 * @param pack - Published package and its verified metadata.
 * @param inputs - Pinned source files and tool inputs.
 * @param executables - Perl interpreters selected for the installation.
 */
export async function checkPerlEnvelopeTrial(dir,t,expected,pack,inputs,executables)
{
	const {route,pass}=expected,c=t.clients.perl;assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,pack.release,["perl"]]);
	const observations={perl: perlEnvelopeClient(c,inputs)};
	checkPerlInstallBindings(c,{...pack.packages,interpreters: executables},executables);
	await checkPerlTrialRecords(t,dir,pack.opened,sha256(inputs.client.perl));
	const digests={api: pack.packages.component.module,runtime: pack.opened.runtime.manifest.files["lib/LeanBridge/Runtime.pm"]};
	for(const row of c.installs)
	{
		const files=await readTrialJson(join(dir,"records",row.configuration,row.mode,"installed-files.json"));
		for(const v of [row.cold,row.relocated])checkEnvelopeLoadedFiles(v.boundary,files,digests,row.interpreter.identity.archname);
	}
	return {semantic: hash({release: pack.release,observations}),original: hash(t)};
}
/**
 * Open the original CPAN Envelope release for one author route.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param root - Root directory for this isolated replay.
 * @param origin - Verified producer and upload identities.
 * @param inputs - Pinned source files and tool inputs.
 * @param config - Original author and consumer configuration.
 */
export async function openPerlEnvelopeOriginals(route,root,origin,inputs,config)
{
	assert.ok(routes.includes(route));const reviewed=route==="reviewed-ir",group=await readTrialJson(join(root,"group.json"));
	assert.deepEqual(group,{candidate: corpusCandidate,verifier: perlEnvelopeSpec.verifier,route,sources: inputs.sources,bounds: {perl: sha256(inputs.bounds.perl)},tools: group.tools,trials: group.trials});
	await assertTrialNames(root,["group.json","handoff","second-handoff",...passes]);assert.equal(group.trials.length,2);
	const originals={};let first,second;
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass);await assertTrialNames(dir,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json","records",...reviewed?["api.binding-ir.json"]:[]]);
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),config);
		if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),inputs.review);
		const pack=await openOriginalPerlHandoff(join(root,i?"second-handoff":"handoff"),dir,route,inputs,group.tools,perlEnvelopePins,
			{module: "LeanBridge::Recursive",version: "0.001"},m=>envelopeModel(m,route));
		if(i)
		{assert.deepEqual(pack,first);second=pack;}else first=pack;
		const t=await readTrialJson(join(dir,"trial.json")),result=await checkPerlEnvelopeTrial(dir,t,{route,pass},pack,inputs,group.tools.executables);
		assert.deepEqual(result,group.trials[i]);assert.equal(result.semantic,origin.builds[route][i]);originals[pass]=t.clients.perl;
	}
	assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	return {...second,group,originals};
}
