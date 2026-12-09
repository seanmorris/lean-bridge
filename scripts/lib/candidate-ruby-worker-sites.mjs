/** @file Resolve specific public Ruby signatures and host-object slots from the shipped binding. */
import assert from "node:assert/strict";

const rows=[
	["Workers.plain","plain","pure","value",null,[]]
	, ["Workshop.read","read","IO","value",null,["error:IO.Error","error:RubyHostException"]]
	, ["Workers.readLeaf","read_leaf","IO","value",null,["error:IO.Error","error:RubyHostException"]]
	, ["Workshop.mapped","mapped","EIO","value",null,["error:EIO.Workshop.mapped"]]
	, ["Workers.reject","reject","EIO","promise","Task",["error:EIO.Workers.reject"]]
	, ["Workers.outcome","outcome","pure","promise","Task",[]]
	, ["Workers.scalar","scalar","pure","promise","Task",[]]
	, ["Workers.relay","relay","BaseIO","promise","Task",["error:TaskIO.Error","error:RubyCallbackException"]]
	, ["Workers.openCursor","open_cursor","BaseIO","async-iterator",null,["error:AsyncStep.Workers.openCursor"]]
	, ["Workers.openErrorCursor","open_error_cursor","BaseIO","async-iterator",null,["error:AsyncStep.Workers.openErrorCursor"]]
];
/**
 * Check the reviewed binding embedded in the package, including both distinct async pull protocols.
 *
 * @param ir - Public IR read from the verified gem.
 */
export function rubyWorkerSites(ir)
{
	const one=(list,fn)=>{const matched=list.filter(fn);assert.equal(matched.length,1);return matched[0];};
	const type=id=>one(ir.types,t=>t.id===id),find=name=>one(ir.declarations,d=>d.source.declaration===name);
	const box=type("host:meter.Box"),boxRef={kind: "named",id: box.id};
	assert.equal(box.kind,"resource");assert.deepEqual(box.host,{dynamic: false,identity: "strong-canonical",targets: ["ruby"]});
	const leased=site=>{
		assert.deepEqual(site.type,boxRef);assert.equal(site.ownership,"lease");assert.deepEqual(site.lifetime,{anchor: null,scope: "explicit"});
		return site.type.id;
	};
	const signatures=rows.map(([decl,name,effect,mode,delivery,errors])=>{
		const d=find(decl),ext=d.source.extensions;
		assert.equal(d.source.producer,"lean");assert.equal(d.name,name);assert.equal(d.resultMode,mode);
		assert.equal(ext["lean-lang.org/effect"],effect);assert.equal(ext["lean-lang.org/delivery"]??null,delivery);
		assert.deepEqual(d.failure,{mode: errors.length?"declared":"none",errors,unexpected: "poison-runtime"});
		return [decl,d.name,ext["lean-lang.org/effect"],d.resultMode,ext["lean-lang.org/delivery"]??null,d.failure.errors];
	});
	const plain=find("Workers.plain"),relay=find("Workers.relay"),cb=type(relay.parameters[1].type.id);
	assert.equal(plain.parameters.length,1);assert.equal(relay.parameters.length,2);
	assert.equal(cb.id,"bridge:Retained_host3_Box_to_host3_Box");assert.equal(cb.kind,"callback");
	assert.equal(cb.callable.parameters.length,1);leased(relay.parameters[0]);leased(relay.result);
	const objectSlots=[plain.parameters[0],plain.result,cb.callable.parameters[0],cb.callable.result].map(leased);
	leased(find("Workers.reject").source.extensions["lean-bridge.dev/error-payload-site"]);
	const u32={kind: "primitive",name: "uint32"};
	assert.deepEqual(find("Workers.scalar").parameters[0].type,u32);assert.deepEqual(find("Workers.scalar").result.type,u32);
	assert.deepEqual(find("Workers.outcome").result.type,{kind: "apply",constructor: "result",arguments: [u32,boxRef]});
	const protocols=[["openCursor","pull","close"],["openErrorCursor","pullIO","closeIO"]].map(triple=>{
		const [open,next,close]=triple.map(s=>"Workers."+s),d=find(open),ext=d.source.extensions;
		const protocol=ext["lean-bridge.dev/pull-protocol"];assert.deepEqual(protocol,{open,next,close});
		assert.deepEqual(d.result.type,boxRef);
		if(open==="Workers.openCursor") leased(ext["lean-bridge.dev/step-error-payload-site"]);
		else assert.equal(ext["lean-bridge.dev/step-failure"],"IO.Error");
		return protocol;
	});
	return {objectSlots,callback: cb.id,signatures,protocols};
}
