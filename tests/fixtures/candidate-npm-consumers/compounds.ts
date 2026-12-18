import * as api from "compounds";
import {field,observations} from "./field-check.js";
const empty:api.Packet = {choice:{tag:"none"},products:[[0,""],[false,"a"]],rows:[],nested:{error:{tag:"none"}}};
const full:api.Packet = {
	choice:{tag:"some",value:{ok:[1n<<200n,undefined]}},products:[[0xffffffff,"\0🌱"],[true,"🌱"]],
	rows:[],nested:{ok:{tag:"some",value:{ok:[0xffffffff,undefined]}}}
};
field("option","choice","transform",[
	() => api.transform(empty).choice.tag === "none",
	() => { const c=api.transform(full).choice; return c.tag==="some" && "ok" in c.value && c.value.ok[0]===(1n<<200n)+1n; }
], () => {
	// @ts-expect-error Option is tagged, not null.
	return api.transform({...full,choice:null});
});
field("result","nested","transform",[
	() => { const n=api.transform(empty).nested; return "error" in n && n.error.tag==="none"; },
	() => { const n=api.transform(full).nested; return "ok" in n && n.ok.tag==="some" && "ok" in n.ok.value && n.ok.value.ok[0]===0xffffffff; }
], () => {
	// @ts-expect-error A Result field must use the ok or error branch.
	return api.transform({...full,nested:{bad:0}});
});
field("tuple","products","transform",[
	() => { const [a,b]=api.transform(empty).products; return a[0]===1 && a[1]==="!" && b[0] && b[1]==="a"; },
	() => { const [a,b]=api.transform(full).products; return a[0]===0 && a[1]==="\0🌱!" && !b[0] && b[1]==="🌱"; }
], () => {
	// @ts-expect-error A pair of pairs is not a flat tuple.
	return api.transform({...full,products:[1,"x",true,"a"]});
});
console.log(JSON.stringify(observations));
