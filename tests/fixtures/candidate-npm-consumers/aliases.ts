import * as api from "aliases";
import {field,observations} from "./field-check.js";
const input:api.PacketView = {count:0,text:"\uFEFF\0",rows:[[]],maybe:{tag:"none"},outcome:{error:"expected"}};
const round=(count:api.Count,expected:api.Count) => api.packet({...input,count}).count === expected;
field("alias","count","packet",[() => round(0,1),() => round(0xffffffff,0)], () => {
	// @ts-expect-error Count preserves UInt32, not a bigint, through the record field.
	return api.packet({...input,count:0n});
});
console.log(JSON.stringify(observations));
