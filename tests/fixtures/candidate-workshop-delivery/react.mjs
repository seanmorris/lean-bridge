/** @file Exercise actual React unmount while Lean is waiting for the component's callback reply. */
/* global Worker */
import React,{useEffect} from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {run,open} from "./client.mjs";

/** Return observations only once both the unmounted task and the worker heap have drained. */
export async function exercisePage()
{
	const page=await run(),mounted=Promise.withResolvers(),root=createRoot(globalThis.document.querySelector("#component"));
	const entered=Promise.withResolvers(),reply=Promise.withResolvers(),cleanup=Promise.withResolvers();
	let updates=0,requested=false;
	const App=()=>{
		useEffect(()=>{
			let task,port,outcome;
			(async()=>{
				const react=await run();port=await open();task=port.run(()=>{entered.resolve();return reply.promise;});
				outcome=task.then(()=>{updates++;return "unexpected-success";},e=>e.code);
				await entered.promise;mounted.resolve(react);
			})().catch(mounted.reject);
			return ()=>{
				(async()=>{
					requested=task.cancel();const reason=await outcome;
					reply.resolve(port.result);await port.dispose();cleanup.resolve(reason);
				})().catch(cleanup.reject);
			};
		},[]);
		return React.createElement("output",null,"Waiting for Lean");
	};
	flushSync(()=>root.render(React.createElement(App)));
	const react=await mounted.promise;flushSync(()=>root.unmount());const reason=await cleanup.promise;
	if(!requested || updates!==0 || reason!=="operation-cancelled" || globalThis.document.querySelector("#component output")) throw new Error("unmount did not cancel the pending call");
	await closeTaskRuntime();
	const w=new Worker(new URL("./worker.mjs",import.meta.url),{type: "module"});
	try
	{
		const worker=await new Promise((ok,bad)=>{w.onmessage=({data})=>{if(data.ready) w.postMessage("run");else if(data.error) bad(new Error(data.error));else ok(data.worker);};w.onerror=e=>bad(new Error(e.message));});
		return {page,react,unmount: {requested,updates,reason},worker};
	}
	finally
	{w.terminate();}
}
