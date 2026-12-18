/** @file Independently specify the public Workshop API from Workshop.lean and its application-owned Box contract. */
import assert from "node:assert/strict";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

const docs=summary=>({summary,details: ""}),prim=name=>({kind: "primitive",name});
export const workshopPins={
	c: {imports: "c3b049505a6ed7f788e6a29478c3a0968d273f569cc44f4c1d24d5e8e0af3cc4",caller: "14a558ee2c82fafcdab0d0899563334e80a69d6bf723ac6a0858a43d68bf1c13",review: "6be372b97b79c22aac8bbaeb6693dbd13cc3178505e4f17c0cc55039016167cb"}
	, cpp: {imports: "3c1628fe2c47c80d11f42f258b45b38fc88722f11231d2f091b958c74ecfa873",caller: "ffabb4833d7e97ffc085724fbd2ab303a629567e7c39b5ace95c1fa8ba0f8221",review: "08be93d29a62513fd307d37ff9156e0b575827d3c32508123a0f5f6da868eb55"}
};
/**
 * Describe the author input without compiling an ordinary project or reading its generated API.
 *
 * @param host - Target language.
 * @param imports - Author's independently declared Box members.
 * @param name - Published component name.
 */
export function workshopReview(host,imports,name="workshop")
{
	assert.ok(Object.hasOwn(workshopPins,host));assert.ok(["workshop","peer"].includes(name));
	const pin=workshopPins[host],cpp=host==="cpp",prefix="LeanBridge.Host."+(cpp?"Cpp":"C")+".Box";
	assert.equal(hashBindingIr(imports),pin.imports);
	const box={kind: "named",id: "host:meter.Box"},u=prim("uint32"),s=prim("string"),choice={kind: "apply",constructor: "result",arguments: [box,u]};
	const site=type=>type===box||type===choice?{type,ownership: "lease",lifetime: {scope: "explicit",anchor: null}}:{type,ownership: "copy",lifetime: null};
	const exception=cpp?"CppHostException":"CHostError",io="error:IO.Error",hostError="error:"+exception;
	const methods=[
		["choose","pure",{box,yes: prim("bool")},choice,[]]
		, ["failWith","EIO",{box},u,[]]
		, ["identity","IO",{box},box,["identity"]]
		, ["make","IO",{value: u},box,["create"]]
		, ["mapped","EIO",{box},u,["read"]]
		, ["read","IO",{box},u,["read"]]
		, ["update","IO",{box,value: u},u,["getLevel","setLevel"]]
		, ...cpp?[
			["bytes","IO",{box,b: prim("bytes")},prim("bytes"),["echoBytes"]]
			, ["natural","IO",{n: prim("nat")},prim("nat"),[]]
			, ["readOnline","IO",{box},u,["read"]]
			, ["shift","IO",{box,n: prim("int")},prim("int"),["shift"]]
			, ["text","IO",{box,s},s,["echoText"]]
		]:[]
	];
	const declarations=methods.sort(([a],[b])=>a<b?-1:a>b?1:0).map(([entry,effect,args,result,members])=>{
		const declaration="Workshop."+entry,errors=effect==="pure"?[]:effect==="EIO"?["error:EIO."+declaration]:members.length?[io,hostError]:[io];
		const effects=[...errors.length?["fails","nondeterministic"]:[],...members.length?["host-call",entry==="make"?"allocates":"reads-resource"]:[],...entry==="update"?["writes-resource"]:[]].sort();
		return {
			id: "lean:"+declaration
			, name: entry.replace(/[A-Z]/gu,m=>"_"+m.toLowerCase())
			, kind: "function",owner: null,overloadKey: declaration
			, typeParameters: [],receiver: null
			, parameters: Object.entries(args).map(([n,t])=>({name: n,...site(t),mutability: t===box?"write":"immutable",optional: false,default: null}))
			, result: site(result),mutability: "immutable",effects
			, failure: {mode: errors.length?"declared":"none",errors,unexpected: "poison-runtime"}
			, resultMode: "value",capabilities: [],assurance: []
			, documentation: docs((effect==="pure"?"Pure":"Synchronous "+effect)+" entry "+declaration+".")
			, source: {producer: "lean",declaration,extensions: {"lean-lang.org/effect": effect,"lean-bridge.dev/host-imports-sha256": pin.imports,"lean-bridge.dev/host-members": members.map(m=>prefix+"."+m),...entry==="failWith"?{"lean-bridge.dev/error-payload-site": site(box)}:{}}}
		};
	});
	const err=(id,n,payload,summary)=>({id,name: n,category: "domain",payload,documentation: docs(summary)});
	const api={
		schemaVersion: 3
		, component: {id: name+"@1.0.0",name,version: "1.0.0"}
		, producers: [{id: "lean",adapter: "lean-bridge-host-exports",adapterVersion: 1,tool: "Lean",toolVersion: "4.32.2",extensions: {}}]
		, types: [{...imports.types[0],source: {producer: "lean",declaration: prefix,extensions: {}}}]
		, declarations
		, errors: [err(io,"IOError",null,"A synchronous Lean IO failure."),err(hostError,exception,null,"An exception raised by a bound "+(cpp?"C++":"C")+" object and propagated through the original Lean IO error."),...Object.entries({failWith: box,mapped: s}).map(([n,t])=>err("error:EIO.Workshop."+n,"EIO_Workshop_"+n,t,"Typed synchronous failure of Workshop."+n+"."))]
		, capabilities: [],assurance: []
		, documentation: docs("Compiled host-object API for "+name+".")
	};
	if(name==="workshop")assert.equal(sha256(canonicalJson(api)),pin.review);
	return api;
}
