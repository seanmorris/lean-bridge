/** @file Downstream browser application: plain page, mounted React and isolated worker cases. */
/* global Worker */
import {exercise} from "./calls.mjs";
import {load} from "./loaders.mjs";
const inWorker=request=>new Promise((resolve,reject)=>{
	const w=new Worker(new URL("./ledger-fault-worker.mjs",import.meta.url),{type: "module"});
	w.onmessage=({data})=>{w.terminate();if(data.error) reject(new Error(data.error));else resolve(data.result);};
	w.onerror=e=>{w.terminate();reject(new Error("Worker failed: "+e.message+" at "+e.filename+":"+e.lineno));};w.postMessage(request);
});
globalThis.runFault=async({target,request})=>{
	if(target==="page") return exercise(request,load);
	if(target==="react") return (await import("./react.mjs")).runUI(request);
	if(target!=="worker" || !Array.isArray(request)) throw new Error("Unknown fault request");
	const io=await load(request[0].ioName),owned=await load(request[0].ownedName);
	const ticket=owned.newTicket(31n,"parent"),workers=[];
	if(io.add(20)!==20) throw new Error("Parent did not start fresh");
	let parentCounter;
	try
	{
		for(const item of request)
		{
			workers.push(await inWorker(item));
			if(owned.serial(ticket)!==31n || io.add(1)!==20+workers.length) throw new Error("Worker retired or mutated its parent");
		}
		parentCounter=io.read_total();
	}
	finally
	{ticket.dispose();}
	if(!ticket.disposed || ticket.dispose() || !owned.close()) throw new Error("Parent did not release its ticket");
	return {workers,parentCounter};
};
