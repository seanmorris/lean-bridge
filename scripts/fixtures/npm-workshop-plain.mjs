/** @file Run the original host-object application on a plain page and in its own dedicated worker. */
/* global Worker */
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {exerciseObjects} from "./object-app.mjs";

globalThis.recordReady.resolve(async()=>{
	let page;
	try
	{
		page=await exerciseObjects();
	}
	finally
	{
		await closeTaskRuntime();
	}
	const job=new Worker(new URL("./object-worker.mjs",import.meta.url),{type: "module"});
	try
	{
		const worker=await new Promise((resolve,reject)=>{
			job.onmessage=({data})=>{
				if(data.ready)job.postMessage("run");
				else if(data.error)reject(new Error(data.error));
				else resolve(data.value);
			};
			job.onerror=e=>reject(new Error(e.message));
		});
		return {page,worker};
	}
	finally
	{
		job.terminate();
	}
});
