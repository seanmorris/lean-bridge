/** @file Verify checked Perl callbacks under both CPAN delivery modes on every ABI. */
import assert from "node:assert/strict";
import {mkdtemp,mkdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {observePerlCallbackRuns,perlCallbackInstallKeys,perlCallbackOutcome,perlCallbackPins} from "../../scripts/lib/candidate-perl-checked-callbacks.mjs";

test("both CPAN install modes on each interpreter and the exact original outcome are required",()=>{
	const keys=perlCallbackInstallKeys();assert.equal(new Set(keys).size,8);
	for(const v of ["5.36.3","5.38.2"])for(const threading of ["threaded","unthreaded"])for(const mode of ["prebuilt-only","build-xs"])assert.ok(keys.includes(v+"-"+threading+"/"+mode));
	const fin={schemaVersion: 1,checks: 31,calls: 5,rejected: 5},sub={schemaVersion: 1,checks: 34,calls: 5,rejected: 6};
	assert.deepEqual(perlCallbackOutcome("fin",fin),fin);assert.deepEqual(perlCallbackOutcome("subtype",sub),sub);
	for(const altered of [sub,{...fin,rejected: 0},{...fin,calls: 4},{...fin,checks: 32},{...fin,passed: true}])assert.throws(()=>perlCallbackOutcome("fin",altered));
	for(const p of Object.values(perlCallbackPins))
{assert.notEqual(...p.trees);for(const d of [p.inputs,p.caller,...p.trees])assert.match(d,/^[a-f0-9]{64}$/u);}
});
test("the Perl observer refuses an available author/handoff or stale install, library-path override and substituted caller",async()=>{
	const root=await mkdtemp(join(tmpdir(),"lb-checked-perl-control-"));try
{
		const parent=join(root,"ordinary"),consumer=join(parent,"consumer-0-prebuilt-only"),src="fixture",command="/absolute/perl";
		await mkdir(consumer,{recursive: true});await writeFile(join(consumer,"check.pl"),src);
		const clean={PATH: "/unavailable"},env={...clean,PERL5LIB: join(consumer,"relocated/lib/perl5")};
		const result={stdout: '{"schemaVersion":1,"checks":31,"calls":5,"rejected":5}',stderr: ""};
		const observe=()=>observePerlCallbackRuns({kind: "fin",folder: root,scratch: root,caller: sha256(src)},async()=>result,clean);
		assert.equal(await observe()(command,["check.pl"],consumer,env),result);
		for(const path of [join(parent,"author"),join(parent,"handoff"),join(consumer,"installed")])
{
			await mkdir(path);await assert.rejects(observe()(command,["check.pl"],consumer,env));await rm(path,{recursive: true});
}
		await assert.rejects(observe()(command,["check.pl"],consumer,{...env,LD_LIBRARY_PATH: "/producer/lib"}));
		await writeFile(join(consumer,"check.pl"),"different");await assert.rejects(observe()(command,["check.pl"],consumer,env));
}finally
{await rm(root,{recursive: true});}
});
