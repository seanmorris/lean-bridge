/** @file Before deduplicating any bytes, reopen both clean builds and check their installed member observations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {packetMemberSites,packetRejections,portablePacketHosts,portablePacketPins,portablePacketRoutes} from "./lib/candidate-portable-packet-inputs.mjs";
import {checkPortableResolver} from "./lib/successor-portable-checked-resolution.mjs";
import {checkRecursivePacketCapture} from "./lib/repaired-recursive-packet-build.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [out,suite,verifier,...other]=process.argv.slice(2);assert.ok(Object.hasOwn(portablePacketPins,suite)&&!other.length);assert.match(verifier,/^[a-f0-9]{40}$/u);
const hash=v=>sha256(canonicalJson(v)),roots=new Set(),pins=portablePacketPins[suite],name=suite+"-api";
/**
 * Decode a retained record and reject bytes that are not canonical JSON.
 *
 * @param p - Path to the retained JSON record.
 */
async function read(p){const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;}
const input=async suffix=>readFile(new URL("../tests/fixtures/candidate-portable-packets/"+suite+suffix,import.meta.url));
for(const route of portablePacketRoutes)
{
	const folder=join(out,route),g=await read(join(folder,"group.json"));
	assert.deepEqual([g.candidate,g.verifier,g.route],[workshopPackageProduct,verifier,route]);assert.equal(g.trials.length,2);
	assert.deepEqual(g.compilations.map(c=>c.pass),["first","second"]);
	const trials=[];
	for(const [i,pass] of ["first","second"].entries())
	{
		const dir=join(folder,pass),t=await read(join(dir,"trial.json")),b=g.compilations[i];
		const model=await read(join(dir,"model.json")),receiptFile="package-set-receipt.json";
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(folder,i?"second-handoff":"handoff",receiptFile)});
		assert.deepEqual(await read(join(dir,receiptFile)),receipt);assert.deepEqual([t.pass,t.route,t.release.sourceTree,receipt.source.treeSha256],[pass,route,pins.trees[route],pins.trees[route]]);
		assert.deepEqual([t.release.receipt,t.release.model,t.release.binding,b.binding],[result.receiptSha256,hash(model),model.bindingIrSha256,model.bindingIrSha256]);
		assert.deepEqual(packetMemberSites(suite,model.bindingIr).map(s=>s.member),{aliases: ["count"],variants: ["current","events"],recursive: ["tree"]}[suite]);
		assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
		const archives={};for(const p of receipt.packages)
		{assert.deepEqual([p.role,p.name,p.artifacts.length],["component",name,1]);archives[p.target]=p.artifacts[0];}
		assert.deepEqual(archives,t.release.archives);
		if(suite==="recursive")checkRecursivePacketCapture(b,{route,pass,config: await read(join(dir,"lean-bridge.exports.json")),review: route==="reviewed-ir"?await read(join(dir,"reviewed.binding-ir.json")):null,release: t.release,roots});
		else
		{
			assert.deepEqual(b.archives,Object.values(archives).map(v=>v.sha256).sort());
			for(const p of [b.project,b.output])
			{assert.match(p,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(p));roots.add(p);}
		}
		for(const [host,{ext,target}] of Object.entries(portablePacketHosts))
		{
			const src=(await input("."+ext)).toString(),python=host==="python";
			const client=sha256(src.replace("__EDGE__",python?"False":"false")),bounds=sha256(src.replace("__EDGE__",python?"True":"true"));
			const pkg=receipt.packages.find(p=>p.target===target),rows=t.clients[host];assert.equal(rows.length,python?2:1);
			for(const [n,r] of rows.entries())
			{
				checkPortableResolver(name,{profile: host,trace: r,pkg,client,bounds,vendor: t.release.vendor,version: ["3.11.18","3.12.16"][n],requires: r.requires});
				assert.deepEqual(r.observations,[false,true].map(relocated=>({relocated,outputs: [suite+"-packet:2\n",pins.output]})));
				if(host==="rust")
				{
					const src=await input("-invalid.rs");assert.deepEqual([r.probes.source,r.probes.exit,r.probes.sites],[sha256(src),101,packetRejections(suite,src,r.probes.errors)]);
				}
			}
		}
		const observations=Object.fromEntries(Object.entries(t.clients).map(([h,v])=>[h,v.map(({archive,source,bounds,observations})=>({archive,source,bounds,observations}))]));
		assert.deepEqual(g.trials[i],{original: hash(t),semantic: hash({release: t.release,observations})});trials.push(t);
	}
	assert.deepEqual(trials[0].release,trials[1].release);assert.equal(g.trials[0].semantic,g.trials[1].semantic);
	console.log("Reopened both "+suite+" "+route+" packet handoffs "+g.trials[0].semantic);
}
assert.equal(roots.size,8);
