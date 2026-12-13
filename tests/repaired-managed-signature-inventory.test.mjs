import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {originalManagedControl} from "../scripts/lib/managed-signature-controls.mjs";
import {checkManagedSignatureApplication,readManagedSignatureControl,managedSignatureControlReceipts} from "../scripts/lib/repaired-managed-signature-inventory.mjs";
const bytes=s=>readFile(new URL("../docs/evidence/package-repair-f3376a0/managed-"+s+"-install-controls.json",import.meta.url));
for(const suite of Object.keys(managedSignatureControlReceipts))test(suite+" controls authenticate original packages, stock resolutions and both installed callers",async()=>{
	const h=await originalManagedControl(suite),b=await bytes(suite);
	for(const g of ["dotnet","jvm"]){
		const real=readManagedSignatureControl(b,suite,g,h),p=g==="jvm"?"kotlin":"dotnet",client=r=>r.application.installs[1].clients[p],run=r=>checkManagedSignatureApplication(suite,g,h,"control",r);
		assert.throws(()=>readManagedSignatureControl(Buffer.concat([b,Buffer.from(" ")]),suite,g,h));
		for(const change of [
			r=>r.producer.job++,r=>r.application.product=r.producer.log,r=>r.application.installs.reverse(),r=>r.application.installs[0].archives[0].bytes++,
			r=>client(r).results.pop(),r=>client(r).results[0].relocated="not the public output",
			r=>{if(g==="jvm")client(r).results[0].resolution.closure={};else client(r).results[0].receipt="0".repeat(64);},
			r=>{if(g==="jvm")client(r).results[1].source=client(r).results[0].source;else client(r).results[1].resolved.compile="lib/other.dll";},
			r=>{if(suite==="defaults")client(r).negative.lines.pop();else client(r).negative={exit:1};}
		]){const bad=structuredClone(real);change(bad);assert.throws(()=>run(bad));}
	}
});
