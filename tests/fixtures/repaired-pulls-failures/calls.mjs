/** @file Distinguish typed failures, argument validation and retirement of the guest in a real installed Pulls application. */
import * as api from "@example/pulls";
import {loadComponent} from "@lean-bridge/runtime";
const id="test:trap",unit={kind: "primitive",name: "unit"},scalar={parameters: [],resultMode: "value"};
const integrity="13ff90868ddcb9a22825ebe19bca7ba32dc23817cabc50d06090719342d77c85";
const diagnostic=await loadComponent({
	id: "test-only-trap",buildHash: integrity,integrity
	, sideModule: new URL("./fault.wasm",import.meta.url)
	, initializer: "initialize_BridgeTestFault"
	, bindingIr: {declarations: [{...scalar,id,kind: "function",result: {type: unit}}]}
	, privateAbi: {version: 2,dispatch: "scalar-frame-v2",exports: [{...scalar,bindingId: id,symbol: "lean_bridge_9a08ea85b538463aadcffcde",result: unit}]}
});
const caught=f=>{
	try
	{ f(); }
	catch(e)
	{return e;}
	throw Error("Expected a failure");
};
const requireThat=(ok,message)=>{if(!ok)throw Error(message);};
/**
 * The diagnostic traps only after all recoverable cases have run; a new realm is required for another invocation.
 *
 * @param alternate - Use a second cursor length in the UI and worker.
 * @param open - A typed client can supply its own checked call.
 * @param payload - Classify the two public error classes at the downstream call site.
 */
export function exercise(alternate,open=n=>api.checked(n),payload=(e,step)=>{
	const type=step?api.Step_Pulls_checked:api.EIO_Pulls_checked;
	if(!(e instanceof type))throw e;return e.payload;
}){
	const initial=api.counts(),limit=alternate?2:1;
	const invalid=caught(()=>open(-1));
	requireThat(invalid instanceof TypeError&&!(invalid instanceof api.EIO_Pulls_checked)&&!(invalid instanceof api.Step_Pulls_checked)&&api.counts()===initial,"Transport validation invoked Lean or became a typed failure");
	const opening=caught(()=>open(0));
	requireThat(opening.code==="error:EIO.Pulls.checked"&&!(opening instanceof api.Step_Pulls_checked)&&payload(opening,false)==="open","Lost the typed open error");
	const cursor=open(limit),values=[];
	for(let i=0;i<limit;i++)values.push(cursor.next().value);
	requireThat(values.every((v,i)=>v===i),"Wrong successful pull");
	const step=caught(()=>cursor.next());
	requireThat(step.code==="error:Step.Pulls.checked"&&!(step instanceof api.EIO_Pulls_checked)&&payload(step,true)==="pull λ","Lost the typed step error");
	requireThat(cursor.next().done&&cursor.return().done,"Failed cursor stayed open");
	const fresh=open(1);requireThat(fresh.next().value===0&&fresh.return().done,"Couldn't recover after the typed error");
	const delta=api.counts()-initial;requireThat(delta===(limit+2)*100+2,"Incorrect close or pull count");
	const trap=caught(()=>diagnostic.call(id,[]));requireThat(trap instanceof WebAssembly.RuntimeError&&/unreachable/iu.test(trap.message),"Not a guest trap");
	for(const f of [()=>api.counts(),()=>open(1),()=>diagnostic.call(id,[])])
	{
		const e=caught(f);requireThat(e instanceof Error&&/retired|poisoned/iu.test(e.message)&&!(e instanceof api.Step_Pulls_checked)&&!(e instanceof api.EIO_Pulls_checked),"Retired heap resumed or became a declared failure");
	}
	return {validation: invalid.constructor.name,open: opening.payload,step: step.payload,values,delta,retired: true};
}
