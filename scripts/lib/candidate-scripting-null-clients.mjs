/** @file Use the unchanged public nullable-value programs against exact offline packages on every scripting floor. */
import assert from "node:assert/strict";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,rmdir,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {runVerifiedPerlInstall} from "./candidate-perl-proof.mjs";
import {checkNamedNullInstall,installNamedNullGem,installNamedNullWheel} from "./successor-scripting-null-install.mjs";

/**
 * Preserve loaded file provenance, normalizing only the unique installation root.
 *
 * @param profile - Original scripting consumer.
 * @param result - Actual process output.
 * @param root - Absolute expected installation root.
 * @param version - Pinned interpreter version observed for that consumer.
 */
export function checkScriptingNullOutput(profile,result,root,version)
{
	assert.ok(["python","ruby","perl"].includes(profile));assert.equal(result.stderr,"");
	const o=JSON.parse(result.stdout);assert.equal(o.checks,36);assert.equal(o[profile],version);
	assert.deepEqual(Object.keys(o).sort(),["api","checks",profile,...profile==="ruby"?["gem_root"]:[]].sort());
	const rel=p=>{assert.ok(p.startsWith(root+"/"));const s=p.slice(root.length+1);assert.ok(s.split("/").every(n=>n && n!==".." && n!=="."));return s;};
	const api=rel(o.api);
	if(profile==="ruby")
	{const gem=rel(o.gem_root);assert.ok(gem.startsWith("gems/") && api.startsWith(gem+"/"));return {...o,api,gem_root: gem};}
	assert.ok(api.startsWith(profile==="python"?"venv/":"installed/lib/perl5/"));
	assert.ok(profile==="python"?api.includes("/lean_host_null_demo/"):api.endsWith("LeanBridge/HostNullDemo.pm"));
	return {...o,api};
}
/**
 * Install and trace the exact CPAN pair, then move it and repeat the original program.
 *
 * @param opts - Exact interpreter, install mode, verified handoff and caller.
 */
export function runScriptingNullPerl(opts)
{
	const {command,caller}=opts;
	return runVerifiedPerlInstall(opts,"LeanBridge::HostNullDemo",async({root,env,runCopied,interpreter,abis})=>{
		const version="v"+interpreter.identity.version,run=(r,e)=>runCopied(command,["consumer.pl"],r,e);
		const first=checkScriptingNullOutput("perl",await run(root,env),root,version),moved=root+"-relocated";await rename(root,moved);
		await assert.rejects(lstat(root),{code: "ENOENT"});assert.deepEqual(await readFile(join(moved,"consumer.pl")),caller);
		const prefix=join(moved,"installed"),second=checkScriptingNullOutput("perl",await run(moved,{...env,PERL5LIB: join(prefix,"lib/perl5")}),moved,version);
		assert.deepEqual(second,first);assert.deepEqual(abis[0],abis[1]);
		return {prefix,observation: {first,relocated: second,abi: abis[0]}};
	});
}
/**
 * Fresh venv or gem home; run before and after moving the app with the feed gone.
 *
 * @param opts - Selected host, caller, expected version and authenticated release archive.
 * @param opts.load - Pinned candidate module loader.
 * @param opts.profile - Python or Ruby.
 * @param opts.command - Explicit absolute interpreter path.
 * @param opts.gemCommand - Explicit RubyGems path for MRI.
 * @param opts.version - Expected public version field.
 * @param opts.handoff - Verified package-set root.
 * @param opts.pkg - Exact prepared package entry.
 * @param opts.caller - Unmodified public application source bytes.
 * @param [opts.named] - Install by public name from a one-archive feed with dependencies enabled.
 */
export async function runScriptingNullLanguage({load,profile,command,gemCommand,version,handoff,pkg,caller,named=false})
{
	const python=profile==="python";assert.ok(python || profile==="ruby");assert.equal(pkg.artifacts.length,1);
	const [a]=pkg.artifacts,tmp=await mkdtemp(join(tmpdir(),"lb-scripting-null-app-")),feed=named?join(tmp,"feed"):tmp,archive=join(feed,basename(a.path)),original=join(tmp,"installed"),moved=join(tmp,"relocated"),n=python?"consumer.py":"consumer.rb";
	try
	{
		if(named)await mkdir(feed);
		await mkdir(original);await copyFile(join(handoff,a.path),archive);await writeFile(join(original,n),caller,{flag: "wx"});
		let invoke,verify,resolution;
		if(python)
		{
			const {installFinContainerEdgePython,runFinContainerEdgePython,verifyFinContainerEdgePythonEnvironment}=await load("tests/helpers/fin-container-edge-python-closure.mjs");
			const install=named?(await import("../../tests/helpers/fin-container-edge-python-closure.mjs")).installFinContainerEdgePython:installFinContainerEdgePython;
			const result=await install({baseCommand: await realpath(command),root: original,archive,archiveSha256: a.sha256,receiptPath: "lean_host_null_demo/lean_bridge/package-receipt.json",installByName: named?installNamedNullWheel:null});
			const {context}=result;resolution=result.resolution;
			const at=r=>({...context,venv: join(r,"venv")});verify=r=>verifyFinContainerEdgePythonEnvironment(at(r));invoke=r=>runFinContainerEdgePython(at(r),[n],r);
		}
		else
		{
			const {installFinContainerEdgeRuby,runFinContainerEdgeRuby,verifyFinContainerEdgeRubyEnvironment}=await load("tests/helpers/fin-container-edge-ruby-closure.mjs");
			const install=named?(await import("../../tests/helpers/fin-container-edge-ruby-closure.mjs")).installFinContainerEdgeRuby:installFinContainerEdgeRuby;
			const result=await install({command,gemCommand,root: original,archive,archiveSha256: a.sha256,installByName: named?installNamedNullGem:null});
			const {context}=result;resolution=result.resolution;
			const at=r=>({...context,gems: join(r,"gems")});verify=r=>verifyFinContainerEdgeRubyEnvironment(at(r));invoke=r=>runFinContainerEdgeRuby(at(r),[n],r);
		}
		await unlink(archive);
		if(named)
		{await rmdir(feed);await assert.rejects(lstat(feed),{code: "ENOENT"});checkNamedNullInstall(profile,resolution,a.sha256);}
		const first=checkScriptingNullOutput(profile,await invoke(original),original,version);
		await rename(original,moved);await assert.rejects(lstat(original),{code: "ENOENT"});
		assert.deepEqual(await readFile(join(moved,n)),caller);const relocated=checkScriptingNullOutput(profile,await invoke(moved),moved,version);
		assert.deepEqual(relocated,first);const closure=await verify(moved);
		return {archive: a.sha256,caller: sha256(caller),interpreter: sha256(await readFile(command)),first,relocated,closure,...named?{resolution}:{}};
	}
	finally
	{await rm(tmp,{recursive: true});}
}
