/** @file The synchronous CPAN contract. Staging it or reading another host's receipt grants no installed cells. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {dialsInputs,dialsRoutes} from "./candidate-dials.mjs";

export const perlCursorTrees={
	"ordinary-source": "7820cf4d0a3822de12dc4d3ac7a0a7e516d58d7a4397f86fd7467b4d951b2db0"
	, "reviewed-ir": "3a052a4e9831ab8678d5fe23e125338a8419e5c49dab70f9f3ffb11a6ef7bbf6"
};
/**
 * Stage both author routes from the frozen candidate before creating any package.
 *
 * @param cwd - The clean candidate checkout, also the current directory.
 */
export async function perlCursorInputs(cwd)
{
	const inputs=await dialsInputs(cwd,"cpan");
	assert.equal(sha256(canonicalJson(inputs.sources)),"12553d35d6794c527c8db4e3438d85dedc34d55b6c1b92ee1e5e0eb587e14bd4");
	const {inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs");
	const tmp=await mkdtemp(join(tmpdir(),"lb-perl-dials-author-")),configs={};
	try
	{
		for(const route of dialsRoutes)
		{
			const root=join(tmp,route),reviewed=route==="reviewed-ir";
			const cfg=await inputs.configure(root,route,reviewed?inputs.independentReview:undefined);
			assert.deepEqual(cfg.targets,{cpan: {module: "LeanBridge::Dials",version: "0.001"}});
			assert.equal(Object.hasOwn(cfg,"exports"),!reviewed);
			assert.equal((await inspectLeanProject(root)).sourceTreeSha256,perlCursorTrees[route]);
			configs[route]=cfg;
		}
	}finally
	{await rm(tmp,{recursive: true});}
	return {...inputs,configs};
}

/**
 * Check the public observations and which PM/XS files this process actually loaded.
 *
 * @param result - JSON written by the installed public Perl caller.
 * @param arch - Architecture from the independently probed interpreter.
 * @param files - Actual file sizes and digests measured under the installed prefix.
 */
export function checkPerlCursorObservation(result,arch,files)
{
	const {loaded,...behavior}=result;
	checkCursorBehavior(behavior);
	assert.ok(["x86_64-linux","x86_64-linux-thread-multi"].includes(arch));
	const paths=["Runtime","Dials"].flatMap(role=>["LeanBridge/"+role+".pm","auto/LeanBridge/"+role+"/"+role+".so"]);
	assert.deepEqual(Object.keys(loaded).sort(),paths.sort());
	for(const p of paths)
	{
		const f=files["lib/perl5/"+arch+"/"+p];assert.ok(f,p);assert.match(f.sha256,/^[0-9a-f]{64}$/u);
		assert.equal(loaded[p],f.sha256,p);
	}
	return behavior;
}

/**
 * Check the public values, protocol errors, finalization and recovery from an installed caller.
 *
 * @param behavior - The caller's observations without its host-specific installed paths.
 */
export function checkCursorBehavior(behavior)
{
	const ns="LeanBridge::Dials::";assert.deepEqual(behavior,{
		counts: [0,10000,10101,10101]
		, empty: []
		, units: [[null],[null],[],[]]
		, first: [0]
		, factory: [ns+"Error::checked","Dials.checked","factory"]
		, step: [ns+"StepError::checked","Dials.checkedNext","step"]
		, after_step: []
		, before_io: [null],io: [ns+"IOError","Dials.nextUnit","unit step"]
		, ticket: [ns+"StepError::tickets","TicketPulls.nextTicket",1,1,83,1]
		, recovered: [0,1],state: "closed",async_loaded: 0
	});
}

/**
 * Run each public caller in a fresh interpreter and observe its post-exit finalizer.
 *
 * @param dir - Isolated consumer directory.
 * @param call - Start one fresh process in this directory.
 * @param arch - Architecture of the selected Perl.
 * @param files - Independently measured installation inventory.
 */
export async function runPerlCursorClients(dir,call,arch,files)
{
	const marker=join(dir,"state"),modes={};
	const execute=async(name,args)=>{
		await writeFile(marker,"open");
		const output=await call(name,args);
		assert.equal(await readFile(marker,"utf8"),"closed",name+" "+args.join(" "));
		return output;
	};
	for(const mode of ["iterate","fork","shutdown"])
	{
		modes[mode]=await execute("consumer.pl",[mode]);assert.equal(modes[mode],mode+" passed\n");
	}
	const observation=JSON.parse(await execute("observations.pl",[]));
	checkPerlCursorObservation(observation,arch,files);return {modes,observation};
}
