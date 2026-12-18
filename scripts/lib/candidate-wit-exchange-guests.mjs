/** @file Build the guest owner and two fail-once callback providers against installed public WIT. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {cp,mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {promisify} from "node:util";
import {witCoreInterface} from "../../src/backends/wit/application-operations.mjs";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * Only downstream construction and capture observation extend the public registration world.
 * The publisher owns the callback signature; both providers must target that original world.
 *
 * @param candidate - Frozen checkout for the independently defined Box owner.
 * @param wit - Unchanged installed publisher interfaces.
 * @param app - Empty consumer working directory.
 * @param wasm - Path to the wasm-tools executable.
 */
export async function exchangeGuests(candidate,wit,app,wasm)
{
	await mkdir(app);
	const world=join(app,"public"),run=promisify(execFile);
	await cp(wit,world,{recursive: true});
	const path=join(world,"callbacks.wit"),callbacks=await readFile(path,"utf8");
	const decl="resource %call-box-to-box {";
	assert.equal(callbacks.split(decl).length,2);
	await writeFile(path,callbacks.replace(decl,"released-captures: func() -> u32;\n  "+decl
		+" capture: static func(input: own<%box>, reply: own<%box>) -> own<%call-box-to-box>;"));
	const [,pkg]=/^package ([^;]+)@1\.0\.0;/u.exec(callbacks),[,objects]=/use (\S+\/objects@1\.0\.0)\.\{/u.exec(callbacks);
	const names={OBJECTS: objects,CALLS: pkg+"/callbacks@1.0.0",API: pkg+"/api@1.0.0",TASKS: pkg+"/object-tasks@1.0.0"};
	const hashes={};
	const compile=async(id,source,buildWit,checkWit,worldName)=>{
		await writeFile(join(app,id+".wat"),source,{flag: "wx"});
		const tool=(...args)=>run(wasm,args,{cwd: app});
		await tool("component","embed",buildWit,"--world",worldName,id+".wat","-o",id+".core");
		await tool("component","new",id+".core","-o",id+".wasm");
		await tool("component","targets",checkWit,"--world",worldName,id+".wasm");
		hashes[id]=sha256(await readFile(join(app,id+".wasm")));
	};
	const owner=await readFile(join(candidate,"tests/fixtures/static-host-workers/guest-box.wat.in"),"utf8");
	const objectsWit=join(wit,"deps/objects.wit");
	await compile("owner",owner.replaceAll("@IFACE@",witCoreInterface(objects)),objectsWit,objectsWit,"owner");
	const template=await readFile(new URL("../../tests/fixtures/candidate-wit-exchange/provider.wat.in",import.meta.url),"utf8");
	const provider=template.replace(/@(CALLS|OBJECTS)@/gu,(_,key)=>witCoreInterface(names[key]));
	for(const [id,which] of [["echo","$input"],["swap","$reply"]])
		await compile(id,provider.replace("@RETURNED_BOX@",()=>which),world,wit,"registrations");
	return {names,hashes,provider: sha256(template)};
}
