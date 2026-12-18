/** @file Run the original public callers in a plain page and a real dedicated worker without React. */
/* global Worker */
import {exercise} from "./calls.mjs";

globalThis.recordReady.resolve(async()=>{
	const page=exercise(false);
	const worker=await new Promise((resolve,reject)=>{
		const w=new Worker(new URL("./worker.mjs",import.meta.url),{type: "module"});
		w.onmessage=e=>{w.terminate();resolve(e.data);};
		w.onerror=e=>{w.terminate();reject(new Error(e.message));};
	});
	return {page,worker};
});
