/** @file Settle the application's pending task in a plain browser tab and its own dedicated worker. */
/* global Worker */
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {run} from "./client.mjs";

globalThis.recordReady.resolve(async()=>{
	let page;
	try
	{
		page=await run();
	}
	finally
	{
		await closeTaskRuntime();
	}
	const job=new Worker(new URL("./worker.mjs",import.meta.url),{type: "module"});
	try
	{
		const worker=await new Promise((resolve,reject)=>{
			job.onmessage=({data})=>{
				if(data.ready)job.postMessage("run");
				else if(data.error)reject(new Error(data.error));
				else resolve(data.worker);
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
