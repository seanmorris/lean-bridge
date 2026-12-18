/** @file Drive a real installed task from the dedicated worker's independent runtime. */
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {run} from "./client.mjs";
globalThis.onmessage=async()=>{
	try
	{const worker=await run();await closeTaskRuntime();globalThis.postMessage({worker});}
	catch(e)
	{globalThis.postMessage({error: String(e)});}
};
globalThis.postMessage({ready: true});
