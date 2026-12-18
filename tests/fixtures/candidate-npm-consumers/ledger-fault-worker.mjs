/** @file Run one fault in the dedicated worker's heap, not the parent page. */
import {exercise} from "./calls.mjs";
import {load} from "./loaders.mjs";
globalThis.onmessage=async({data})=>{
	try
	{globalThis.postMessage({result: await exercise(data,load)});}
	catch(error)
	{globalThis.postMessage({error: String(error.stack??error)});}
};
