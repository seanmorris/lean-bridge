import * as api from "lists";
import {field,observations} from "./field-check.js";
const empty:api.Packet = {sequences:[],branches:[],buffers:[],arrays:[]};
const input:api.Packet = {...empty,sequences:[[0,0xffffffff],[],[7]]};
field("list","sequences","transform",[
	() => api.transform(empty).sequences.length === 0,
	() => {
		const rows = api.transform(input).sequences;
		return rows.length === 3 && rows[0][0] === 7 && !rows[1].length &&
			rows[2][0] === 0xffffffff && rows[2][1] === 0 && input.sequences[0][0] === 0;
	}
], () => {
	// @ts-expect-error A nested List field requires UInt32 values, not strings.
	return api.transform({...input,sequences:[["wrong"]]});
});
console.log(JSON.stringify(observations));
