/** @file Check host identities and effects in the Rust interface shipped inside a component crate. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const box={kind: "named",id: "host:meter.Box"},dial={kind: "named",id: "host:meter.Dial"};
const uint={kind: "primitive",name: "uint32"};
const object="HostRef<H::Object0>",input="v0:&impl AsHost<H::Object0>";
const task=(value,start,callback,outer="Infallible")=>"Result<Task<"+[value,start,callback].join(",")+">,Error<"+outer+">>";
const items=err=>"Result<Items<"+object+","+err+">,Error<Infallible>>";
const functions={
	identity: "(&self,"+input+")->Result<"+object+",HostCallError<Infallible>>"
	, handoff: "<R1:AsHost<H::Object1>+'static>(&self,"+input+",v1:impl Fn("+object+")->Result<R1,CallbackError>+'static,v2:impl Fn(HostRef<H::Object1>)->Result<u32,CallbackError>+'static)->"+task("u32","Infallible","CallbackError")
	, checked_relay: "<R2:AsHost<H::Object0>+'static>(&self,"+input+",v1:bool,v2:impl Fn("+object+")->Result<R2,CallbackError>+'static)->"+task(object,object,"CallbackError")
	, later_failure: "(&self,"+input+",v1:bool)->"+task(object,"Infallible","Infallible")
	, dormant: "(&self)->"+task("u32","Infallible","Infallible")
	, series: "(&self,"+input+")->"+items(object)
	, finite: "(&self,"+input+")->"+items("Infallible")
	, broken: "(&self,"+input+")->"+items("Infallible")
};
const one=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Relate the public Rust type slots to the named Lean types and check both sides of handoff.
 * This inspects a package surface; it is not evidence that a consumer called it.
 *
 * @param lib - The packaged src/lib.rs bytes.
 * @param ir - Binding IR from that same crate.
 */
export function rustWorkerApi(lib,ir)
{
	const source=lib.toString("utf8"),type=id=>one(ir.types.filter(t=>t.id===id));
	const fn=name=>one(ir.declarations.filter(d=>d.id==="lean:"+name));
	assert.deepEqual([type(box.id).host.identity,type(dial.id).host.identity],["weak-canonical","strong-canonical"]);
	assert.ok(source.includes("Box=$t0:ty,Dial=$t1:ty"));
	assert.ok(source.includes("type Object0=$t0;\ntype Object1=$t1;"));
	const identity=fn("Workshop.identity"),handoff=fn("Jobs.handoff");
	assert.deepEqual([identity.parameters.map(p=>p.type),identity.result.type],[[box],box]);
	assert.equal(handoff.parameters.length,3);assert.deepEqual(handoff.parameters[0].type,box);assert.deepEqual(handoff.result.type,uint);
	const callback=(p,from,to)=>{
		assert.equal(p.type.kind,"named");const c=type(p.type.id).callable;
		assert.deepEqual([c.parameters.map(v=>v.type),c.result.type,c.failure.mode,c.failure.errors],[[from],to,"declared",["error:RustCallbackError"]]);
	};
	callback(handoff.parameters[1],box,dial);callback(handoff.parameters[2],dial,uint);
	const ext=fn("Jobs.checkedRelay").source.extensions;
	assert.deepEqual([ext["lean-lang.org/effect"],ext["lean-lang.org/delivery"],ext["lean-bridge.dev/task-failure"]],["EIO","Task","IO.Error"]);
	const signatures={};
	for(const [name,tail] of Object.entries(functions))
	{
		const decl=one([...source.matchAll(new RegExp("pub fn "+name+"\\b([^{}\\n]*)\\{","gu"))])[1];
		assert.equal(decl,tail,name);signatures[name]=decl;
	}
	return {library: sha256(lib),signatures: sha256(canonicalJson(signatures)),handoff: [box.id,dial.id]};
}
