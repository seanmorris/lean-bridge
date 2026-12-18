/** @file Verify cold and physically relocated application-produced Fin replies using the shared CPAN install tracer. */
import assert from "node:assert/strict";
import {access,copyFile,readFile,rename} from "node:fs/promises";
import {dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";

const fixture=n=>new URL("../../tests/fixtures/candidate-option-fin-consumers/"+n,import.meta.url);
const load=f=>import(new URL("../../"+f,import.meta.url));
/**
 * Trace both XS modules and all native bytes back to their original archives. Move the whole consumer
 * before replay; neither the checkout nor any compiler is added to the application environment.
 *
 * @param handoff - One original package set.
 * @param ref - Authenticated producer identities.
 * @param command - Absolute interpreter path.
 * @param identity - Expected architecture, version and threading configuration.
 * @param mode - Prebuilt XS or XS-only fallback.
 * @param output - New trace directory for this installation.
 * @param [options] - Optional component-only resolver and immutable product helper loader.
 */
export async function perlFinConsumer(handoff,ref,command,identity,mode,output,options={})
{
	const receiptPath=join(handoff,"package-set-receipt.json");
	assert.equal(sha256(await readFile(receiptPath)),ref.receipt);
	const {receipt}=await readVerifiedPackageSetReceipt({receiptPath});assert.equal(receipt.source.treeSha256,ref.tree);
	const {packages}=receipt;assert.deepEqual(Object.fromEntries(packages.map(p=>[p.role,p.artifacts[0].sha256])),ref.archives);
	const caller=await readFile(fixture("valid.pl"));
	const row=await runVerifiedPerlInstall({load: options.loadCandidate??load,resolveComponent: options.resolveComponent,configuration: identity.configuration,command,mode,handoff,packages,caller,output},
		"LeanBridge::FinReplies",async({root,runCopied,copiedCleanEnvironment,interpreter})=>{
			assert.deepEqual(interpreter,identity);
			await copyFile(fixture("boundary.pl"),join(root,"boundary.pl"));
			const run=async cwd=>{
				const lib=join(cwd,"installed/lib/perl5"),args=["-I"+join(lib,identity.identity.archname),"-I"+lib];
				assert.deepEqual(JSON.parse(await readFile(join(lib,identity.identity.archname,"LeanBridge/Runtime/target.json"))),{glibcMinimumVersion: "2.38"});
				const env={...copiedCleanEnvironment,LANG: "C",LC_ALL: "C",LEAN_NUM_THREADS: "1"};
				const good=await runCopied(command,[...args,"consumer.pl"],cwd,env);
				assert.equal(good.stderr,"");assert.equal(good.stdout,"option-fin-valid:9; bare callback rejected before entry\n");
				const result=await runCopied(command,[...args,"boundary.pl"],cwd,env);
				assert.equal(result.stderr,"");return JSON.parse(result.stdout);
			};
			const first=await run(root),moved=join(dirname(root),"moved app");await rename(root,moved);
			await assert.rejects(access(root),{code: "ENOENT"});
			assert.deepEqual(await run(moved),first,"Relocation changed a mathematical observation");
			return {prefix: join(moved,"installed"),observation: {validChecks: 9,locations: ["initial","relocated"],observations: first}};
		}
	);
	const {observations,...install}=row;
	return {receipt: ref.receipt,archives: ref.archives,...install,observations};
}
