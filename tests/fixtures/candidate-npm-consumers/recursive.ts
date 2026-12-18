import * as api from "recursive";
import {field,observations} from "./field-check.js";
const empty:api.Tree = {kind:"branch",children:[]};
const input:api.Envelope = {tree:empty,alternatives:[],fallback:{tag:"none"},outcome:{error:"unused"},marker:{tag:"none"}};
field("recursive","tree","envelope",[
	() => { const t=api.envelope(input).tree; return t.kind==="branch" && !t.children.length; },
	() => {
		const t=api.envelope({...input,tree:{kind:"branch",children:[{kind:"branch",children:[empty]}]}}).tree;
		return t.kind==="branch" && t.children.length===1 && t.children[0].kind==="branch" &&
			t.children[0].children.length===1 && t.children[0].children[0].kind==="branch" && !t.children[0].children[0].children.length;
	}
], () => {
	// @ts-expect-error A recursive child must itself be a Tree.
	return api.envelope({...input,tree:{kind:"branch",children:[7]}});
});
console.log(JSON.stringify(observations));
