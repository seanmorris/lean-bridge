/** @file Execute async demands from a real page, a mounted React control and an independent module worker. */
/* global Worker */
import React from "react";
import {createRoot} from "react-dom/client";
import {flushSync} from "react-dom";
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {exercise} from "./calls.mjs";

globalThis.recordReady.resolve(async()=>{
	const page=await exercise(false),root=createRoot(globalThis.document.querySelector("main")),done=Promise.withResolvers();
	try
	{
		/** Display the state produced by an actual async cursor demand. */
		function Probe()
		{
			const [result,set]=React.useState(null);
			return React.createElement("button",{onClick: async()=>{
				try
				{const r=await exercise(true);flushSync(()=>set(r));done.resolve();}
				catch(e)
				{done.reject(e);}
			}},result?JSON.stringify(result):"run");
		}
		flushSync(()=>root.render(React.createElement(Probe)));const button=globalThis.document.querySelector("button");
		button.click();await done.promise;const react=JSON.parse(button.textContent);
		const worker=await new Promise((ok,no)=>{
			const w=new Worker(new URL("./worker.mjs",import.meta.url),{type: "module"});
			w.onmessage=e=>{w.terminate();if(e.data.error) no(Error(e.data.error));else ok(e.data.value);};
			w.onerror=e=>{w.terminate();no(Error(e.message));};
		});
		return {page,react,worker};
	}
	finally
	{flushSync(()=>root.unmount());await closeTaskRuntime();}
});
