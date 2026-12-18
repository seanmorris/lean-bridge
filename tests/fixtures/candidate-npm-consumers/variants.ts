import * as api from "variants";
import {field,observations} from "./field-check.js";
const packet:api.Packet = {current:{kind:"idle"},events:[],fallback:{tag:"none"},modes:[]};
const read=(current:api.Signal) => {
	const n=api.nested({kind:"packet",value:{...packet,current}});
	if(n.kind!=="packet") throw Error("wrong outer constructor");
	return n.value.current;
};
field("variant","current","nested",[
	() => read({kind:"stopped"}).kind === "stopped",
	() => { const s=read({kind:"data",count:0xffffffff,label:"\0🌱"}); return s.kind==="data" && s.count===0xffffffff && s.label==="\0🌱"; }
], () => {
	// @ts-expect-error The data branch of this field requires its label.
	return api.nested({kind:"packet",value:{...packet,current:{kind:"data",count:1}}});
});
console.log(JSON.stringify(observations));
