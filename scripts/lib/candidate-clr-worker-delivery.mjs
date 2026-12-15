/** @file Public delivery contracts proved by the existing CLR handoffs; no Lean rebuild or substitute package. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {clrWorkerReview,clrWorkerClient,checkClrWorkerRuns} from "./candidate-clr-worker-witness.mjs";
export const clrDonor="b135049419f9035eacc75b94d4b41a1679527ce13dd5de22b89a0364ec51c1de";
/**
 * The NuGet cache projection used in tests/helpers/fin-container-edge-dotnet-closure.mjs. The ZIP is verified separately.
 *
 * @param name - Expected package name.
 * @param inventory - Expected installed package members.
 */
export function clrNugetCacheMembers(name,inventory)
{
	const out={};assert.match(name,/^[A-Za-z][A-Za-z0-9_.-]*$/u);
	for(const required of ["[Content_Types].xml","_rels/.rels",name+".nuspec"])assert.ok(Object.hasOwn(inventory,required),required);
	for(const [path,entry] of Object.entries(inventory))
	{
		if(path==="[Content_Types].xml"||path==="_rels/.rels")continue;
		const cachePath=path===name+".nuspec"?name.toLowerCase()+".nuspec":path;
		assert.ok(!Object.hasOwn(out,cachePath),cachePath);out[cachePath]=entry;
	}
	return out;
}
export const deliveryMessage="C#: ordered IO; typed EIO and payload; rejected, recovered and poisoned tasks; cancelled once after a late callback";
export const deliverySourcePins={"Delivery.cs": "4dd97c0a4ac36e3df563effe20df0eba9f7dc6ebc00c3dc46e5651beb2f65c59","Installed.cs": clrWorkerClient,"Audit.cs": "aa5bb1391377472075d9ba816fdbf75f65973edac8ba7df44d80da38451a74f9"};
export const clrProject='<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net8.0</TargetFramework><StartupObject>DeliveryProof</StartupObject><Nullable>enable</Nullable><AllowUnsafeBlocks>true</AllowUnsafeBlocks><UseAppHost>false</UseAppHost><DebugType>none</DebugType><Deterministic>true</Deterministic><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup><ItemGroup><PackageReference Include="Acme.Workshop" Version="[1.0.0]"/><PackageReference Include="Acme.Peer" Version="[1.0.0]"/></ItemGroup></Project>';
/**
 * Collect the worker delivery inputs from both repositories.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param verifier - Revision of the independent verifier.
 * @param donor - Original worker build records.
 */
export async function clrDeliveryInputs(checkout,verifier,donor)
{
	const paths={"Delivery.cs": join(verifier,"tests/fixtures/candidate-clr-worker-delivery/Delivery.cs"),"Installed.cs": join(checkout,"tests/fixtures/dotnet-host-workers/Installed.cs"),"Audit.cs": join(checkout,"tests/fixtures/dotnet-sync-io/Audit.cs")};
	const sources={};for(const [key,p] of Object.entries(paths))sources[key]=sha256(await readFile(p));assert.deepEqual(sources,deliverySourcePins);
	for(const p of ["tests/fixtures/dotnet-host-workers/Installed.cs","tests/fixtures/dotnet-sync-io/Audit.cs"])assert.equal(sources[p.split("/").at(-1)],donor.control.inputs[p]);
	return {paths,sources};
}
/**
 * Identify worker delivery sites in the public declarations.
 *
 * @param ir - Public binding IR for this author route.
 */
export function clrDeliverySites(ir)
{
	const box={kind: "named",id: "host:meter.Box"},num={kind: "primitive",name: "uint32"},str={kind: "primitive",name: "string"},cb={kind: "named",id: "bridge:Retained_host3_Box_to_host3_Box"};
	const sites={},shape=(name,mode,effect,errors,args,result)=>{
		const hits=ir.declarations.filter(d=>d.source.declaration===name);assert.equal(hits.length,1,name);const [d]=hits,x=d.source.extensions;
		assert.deepEqual([d.source.producer,d.resultMode,x["lean-lang.org/effect"],x["lean-lang.org/delivery"]??null,d.failure,d.parameters.map(p=>p.type),d.result.type],
			["lean",mode,effect,mode==="promise"?"Task":null,{mode: errors.length?"declared":"none",errors,unexpected: "poison-runtime"},args,result]);
		sites[name]={mode,effect,errors};return x;
	};
	const io=["error:IO.Error","error:DotNetHostException"],task=["error:TaskIO.Error","error:DotNetCallbackException"];
	shape("Workshop.read","value","IO",io,[box],num);shape("Workshop.update","value","IO",io,[box,num],num);
	shape("Workshop.mapped","value","EIO",["error:EIO.Workshop.mapped"],[box],num);
	const reject=shape("Workers.reject","promise","EIO",["error:EIO.Workers.reject"],[box],num);
	assert.deepEqual(reject["lean-bridge.dev/error-payload-site"],{type: box,ownership: "lease",lifetime: {scope: "explicit",anchor: null}});
	shape("Workers.outcome","promise","pure",[],[box],{kind: "apply",constructor: "result",arguments: [num,box]});
	for(const name of ["relay","recover"])assert.equal(shape("Workers."+name,"promise","BaseIO",task,[box,cb],box)["lean-bridge.dev/task-failure"],"IO.Error");
	shape("Workers.echo","promise","pure",[],[box],box);shape("Workers.scalar","promise","pure",[],[num],num);
	for(const [id,payload] of [["error:EIO.Workshop.mapped",str],["error:EIO.Workers.reject",box]])assert.deepEqual(ir.errors.filter(e=>e.id===id).map(e=>e.payload),[payload]);
	const publicIr=sha256(canonicalJson(ir));assert.equal(publicIr,clrWorkerReview);return {publicIr,sites};
}
/**
 * Check the output of the CLR worker program.
 *
 * @param o - Output from the installed worker client.
 */
export function clrDeliveryOutput(o)
{
	assert.deepEqual(Object.keys(o).sort(),["ab","ba","delivery","shutdown"]);
	const lines=[];for(const order of ["ab","ba"])
	{assert.equal(o[order].length,2);lines.push(order+": "+o[order][0],o[order][1]);}
	assert.deepEqual(o.shutdown,["owner shutdown cancelled outstanding work; both bindings survived"]);checkClrWorkerRuns(lines.concat(o.shutdown));assert.deepEqual(o.delivery,[deliveryMessage]);
}
