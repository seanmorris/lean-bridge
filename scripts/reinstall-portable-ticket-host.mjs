/** @file Install one Ticket package by public name and compare the original exchange, observer and field clients before and after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {portableExchangeHosts,portableExchangePositions} from "./lib/candidate-portable-exchange.mjs";
import {portableFieldSites} from "./lib/candidate-portable-fields.mjs";
import {namedCheckedCargo} from "./lib/successor-portable-checked-cargo.mjs";
import {runNativeConsumerBinary} from "./lib/native-consumer-binary.mjs";
const [cwd,handoff,depRoot,host,tool,...extra]=process.argv.slice(2);assert.ok(!extra.length&&Object.hasOwn(portableExchangeHosts,host));
const [target,ext]=portableExchangeHosts[host],{packed,facts,programs,fieldHash,floor}=JSON.parse(readFileSync(0,"utf8")),prior=facts.floors[floor];
const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
const p=packed.packages[target],pkg=receipt.packages.find(x=>x.target===target),name="tariff-quotes";
assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,pkg.name,pkg.artifacts],[packed.receipt,packed.tree,name,p.artifacts]);
const src=Object.fromEntries(Object.entries(programs).map(([k,v])=>[k,Buffer.from(v)]));
assert.deepEqual([sha256(src.application),sha256(src.tickets),sha256(src.observer),sha256(src.fields)],[facts.program,facts.ticket,facts.observer,fieldHash]);
assert.deepEqual(portableExchangePositions(host,programs.application,programs.tickets),facts.positions);portableFieldSites(host,programs.fields);
const fields="0,43,44,2,2,3,4\n40,43,44,2,42,43,44\n4294967294,43,44,2,0,1,2\n";
const env=process.env,load=p=>import(pathToFileURL(join(cwd,p)).href),version=execFileSync(tool,[host==="ruby"?"-v":"--version"],{encoding: "utf8"}).trim();
if(host==="ruby")assert.ok(version.startsWith("ruby 3.3.12 "));else assert.equal(version,prior.version);
let witness;
if(host==="rust")
{
	const record=JSON.parse(await readFile(join(depRoot,"dependencies.json"))),deps={record,path: join(depRoot,record.archive)};
	const check=(ticket,field,observed)=>{
		assert.deepEqual([ticket.stderr,field.stderr,observed.stderr,ticket.stdout,field.stdout],["","","",prior.rustTicket.first,fields]);
		assert.equal(observed.stdout,"held:"+prior.held+"\nidentities:"+prior.ownership.join(",")+"\n");return [ticket.stdout,field.stdout,observed.stdout];
	};
	const root=await mkdtemp(join(tmpdir(),"lb-ticket-cargo-"));
	try
	{
		witness=await namedCheckedCargo({root,handoff,pkg,source: src.tickets,bounds: src.fields,env,deps,check,runInstalled: runNativeConsumerBinary,ticketObserver: {application: src.application,program: src.observer}});
		assert.equal(witness.inner,p.manifest);
	}
	finally
	{await rm(root,{recursive: true});}
}
else
{
	const source=await readFile(new URL("./fixtures/candidate-portable-fields/observe."+ext,import.meta.url)),support=Object.fromEntries(["application","tickets","observer"].map(k=>[k+"."+ext,src[k]]));
	const parseResult=stdout=>assert.deepEqual(stdout.trimEnd().split("\n").map(s=>JSON.parse(s)),[prior.ownership,prior.ticketOwnership]);
	const policy={module: "lean_tariff_quotes",resolvePython: true,boundary: fields,support,parseResult};
	witness=await runLanguageFinClient({profile: host,load,handoff,pkg,source,bounds: src.fields,env,python: tool,policy,requestName: name});
	if(host==="python")assert.deepEqual([witness.inner,witness.requires,witness.dependency],[p.manifest,p.requires,prior.dependency]);
}
assert.equal(witness.archive,p.archive);assert.deepEqual(witness.observations.map(o=>o.relocated),[false,true]);
assert.deepEqual(witness.observations[0].outputs,witness.observations[1].outputs);
process.stdout.write(canonicalJson({version,tool: sha256(await readFile(tool)),witness}));
