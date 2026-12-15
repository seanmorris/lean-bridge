/** @file The independently specified protocol is shared by native Dials packages, not by asynchronous streams. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
/**
 * Verify the public Ticket cursor declaration.
 *
 * @param ir - Public binding IR for this author route.
 */
export function checkDialsTicket(ir)
{
	const open=ir.declarations.find(d=>d.source.declaration==="TicketPulls.tickets"),step=ir.errors.find(e=>e.id==="error:Step.TicketPulls.tickets");
	const id="lean:TicketPulls.Ticket",type=ir.types.find(t=>t.id===id);
	assert.deepEqual([type?.kind,type?.representation,type?.source.declaration,open?.result.type.kind,open?.result.type.id,open?.result.ownership],
		["resource","identity","TicketPulls.Ticket","named",id,"lease"]);
	const stamp=type.source.extensions["lean-bridge.dev/resource-identity"];assert.match(stamp,/^[a-f0-9]{64}$/u);
	assert.equal(type.resource.kindId,"resource:TicketPulls.Ticket/"+stamp);
	assert.ok(open.failure.errors.includes(step.id));assert.deepEqual(step.payload,open.result.type);
	return stamp;
}
const base="tests/fixtures/native-immediate-cursor/",projectFiles=["Dials.lean","lakefile.toml","lean-toolchain"];
const protocols=[["sequence","next","BaseIO"],["checked","checkedNext","EIO"],["units","nextUnit","IO"]]
	.map(([factory,next,effect])=>({protocol: {open: "Dials."+factory,next: "Dials."+next,close: "Dials.finish"},effect}));
export const dialsRoutes=["ordinary-source","reviewed-ir"];
const ticket={protocol: {open: "TicketPulls.tickets",next: "TicketPulls.nextTicket",close: "TicketPulls.closeTicket"},effect: "EIO"};
const ticketExports=["TicketPulls.issue","TicketPulls.readTicket","TicketPulls.tickets","TicketPulls.closedTickets"];
const hasTicket=target=>["maven","nuget","cpan"].includes(target);
export const perlDialsReviewSha="d033d80af9149e237ea5101b533977acf79cd3c86643d821f8753968ccdc8af1";
/**
 * Check the iterator operations and their step results.
 *
 * @param observed - Public operations and results recorded by the client.
 */
export function checkDialsProtocols(observed){assert.deepEqual(observed,protocols);}
/**
 * Validate iterator protocol observations from managed applications.
 *
 * @param observed - Public operations and results recorded by the client.
 */
export function checkManagedDialsProtocols(observed){assert.deepEqual(observed,[...protocols,ticket]);}
export {checkManagedDialsProtocols as checkJvmDialsProtocols};
export const dialsOrdinaryRubyTree="a87cecf8fae6d24dff2f17cd1ff2f1d984dce9eff8a45f82795443f9caf70298";
/**
 * Locate Dials cursor sites for the requested target.
 *
 * @param ir - Public binding IR for this author route.
 * @param target - Requested downstream target.
 */
export function dialsSites(ir,target)
{
	assert.equal(ir.schemaVersion,3);
	const byName=new Map(ir.declarations.map(d=>[d.source.declaration,d]));
	const names=["Dials.checked","Dials.counts","Dials.sequence","Dials.units",...hasTicket(target)?ticketExports:[]];
	assert.equal(ir.declarations.length,names.length);assert.deepEqual([...byName.keys()].sort(),names.sort());
	assert.ok(byName.get("Dials.counts").resultMode!=="iterator");
	for(const {protocol: p,effect} of protocols)
	{
		const d=byName.get(p.open),x=d.source.extensions;
		assert.deepEqual([d.id,d.resultMode,d.source.producer,d.effects.includes("async")],["lean:"+p.open,"iterator","lean",false]);
		assert.deepEqual(x["lean-bridge.dev/pull-protocol"],p);assert.equal(x["lean-bridge.dev/pull-effect"],effect);
		assert.deepEqual(x["lean-bridge.dev/native-effects-v1"],{close: ["capability:native.filesystem"]});
	}
	const error="error:Step.Dials.checked";assert.ok(byName.get("Dials.checked").failure.errors.includes(error)&&ir.errors.some(e=>e.id===error));
	if(hasTicket(target))
	{
		const d=byName.get(ticket.protocol.open),x=d.source.extensions,id="error:Step.TicketPulls.tickets";
		assert.deepEqual([d.id,d.resultMode,d.source.producer,d.effects.includes("async"),d.result.ownership],["lean:"+ticket.protocol.open,"iterator","lean",false,"lease"]);
		assert.deepEqual(x["lean-bridge.dev/pull-protocol"],ticket.protocol);assert.equal(x["lean-bridge.dev/pull-effect"],ticket.effect);
		assert.equal(x["lean-bridge.dev/native-effects-v1"],undefined);assert.ok(d.failure.errors.includes(id));
		const step=ir.errors.filter(e=>e.id===id);assert.equal(step.length,1);assert.deepEqual(step[0].payload,d.result.type);
		assert.deepEqual(ir.declarations.filter(d=>d.resultMode==="iterator").map(d=>d.source.declaration).sort(),[...protocols,ticket].map(p=>p.protocol.open).sort());
		return [...protocols,ticket];
	}
	return protocols;
}
export const rubyCursorBoundary={
	snapshots: [0,10000,10101,10101]
	, first: 0
	, factory: ["Dials.checked","factory"]
	, step: ["Dials.checkedNext","step"]
	, units: [true,true]
	, first_unit: true
	, io: ["Dials.nextUnit","unit step"]
	, recovered: [0,1]
	, state: "closed"};
/**
 * Load the frozen Dials author project and client inputs.
 *
 * @param cwd - Working directory of the source checkout.
 * @param target - Requested downstream target.
 * @param product - Immutable product revision under test.
 */
export async function dialsInputs(cwd,target="rubygems",product=corpusCandidate)
{
	const targets={rubygems: ["ruby","rb","ruby-sync-package","dials"],cargo: ["rust","rs","rust-task-package","dials"],"php-native": ["php","php","php-io-package","example/dials"],maven: ["jvm",null,"jvm-io-package","org.example:dials"],nuget: ["clr",null,"dotnet-io-package","Acme.Dials"],cpan: ["perl","pl","perl-io-package","LeanBridge::Dials"]};
	assert.ok(Object.hasOwn(targets,target));const [language,ext,producer,name]=targets[target];
	assert.equal(await realpath(process.cwd()),await realpath(cwd));
	assert.ok(product===corpusCandidate||(["maven","nuget","php-native","rubygems","cargo","cpan"].includes(target)&&product===workshopPackageProduct));
	const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),product);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},read=async p=>{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show","HEAD:"+p));sources[p]=sha256(b);return b;};
	const files={};for(const n of projectFiles)files[n]=await read(base+n);
	const config=JSON.parse(await read(base+"lean-bridge.exports.json"));
	const managed=target==="maven"||target==="nuget",client=managed?null:await read(base+"consumer."+ext);
	for(const p of ["tests/helpers/native-immediate-cursor.mjs","tests/helpers/native-effect-consumers.mjs","tests/helpers/package-set.mjs","src/build/canonical-build.mjs","src/release/package-set-receipt.mjs","src/release/"+producer+".mjs","package-lock.json"])await read(p);
	if(target==="cargo")await read("tests/helpers/rust-task-install.mjs");
	if(target==="php-native")for(const p of ["tests/helpers/php-io-install.mjs","tests/helpers/brick-math.mjs"])await read(p);
	assert.deepEqual(config.iterators,protocols.map(v=>v.protocol));assert.deepEqual(config.nativeEffects,["filesystem"]);
	assert.deepEqual(config.exports,["Dials.sequence","Dials.checked","Dials.units","Dials.counts"]);
	const clients={};let boundary,independentReview;
	if(hasTicket(target))
	{
		files["TicketPulls.lean"]=await read(base+"TicketPulls.lean");
		files["lakefile.toml"]=Buffer.concat([files["lakefile.toml"],Buffer.from('\n[[lean_lib]]\nname = "TicketPulls"\n')]);
		config.modules.push("TicketPulls");config.resources=["TicketPulls.Ticket"];config.exports.push(...ticketExports);config.iterators.push(ticket.protocol);
	}
	if(target==="maven")
	{
		for(const n of ["InstalledCursor.java","InstalledCursor.kt"])clients[n]=await read(base+n);
		clients["Observe.java"]=await read("tests/fixtures/jvm-tasks/Observe.java");
		for(const p of ["tests/helpers/native-immediate-jvm.mjs","tests/fixtures/jvm-sync-io/settings.xml","src/build/compile-jvm-sources.mjs"])await read(p);
		for(const n of ["JavaCursorWitness.java","KotlinCursorWitness.kt"])
		{
			clients[n]=await readFile(new URL("../../tests/fixtures/candidate-jvm-immediate/"+n,import.meta.url));sources["verifier:"+n]=sha256(clients[n]);
		}
	}else if(target==="nuget")
	{
		clients["InstalledCursor.cs"]=await read(base+"InstalledCursor.cs");clients["Audit.cs"]=await read("tests/fixtures/dotnet-sync-io/Audit.cs");
		await read("tests/helpers/native-immediate-dotnet.mjs");
		clients["Boundary.cs"]=await readFile(new URL("../../tests/fixtures/candidate-clr-immediate/Boundary.cs",import.meta.url));sources["verifier:Boundary.cs"]=sha256(clients["Boundary.cs"]);
	}else
	{
		const file=language+"-immediate/observations."+ext;
		boundary=await readFile(new URL("../../tests/fixtures/candidate-"+file,import.meta.url));sources["verifier:"+file.split("/")[1]]=sha256(boundary);
	}
	if(target==="cpan")
	{
		for(const path of ["tests/helpers/native-immediate-perl.mjs","src/release/cpan-install.mjs","src/backends/perl/direct-xs.mjs"])await read(path);
		const bytes=await readFile(new URL("../../tests/fixtures/candidate-perl-immediate/Dials.binding-ir.json",import.meta.url));
		independentReview=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(independentReview));
		assert.equal(sha256(bytes),perlDialsReviewSha);sources["verifier:Dials.binding-ir.json"]=perlDialsReviewSha;
		dialsSites(independentReview,target);checkDialsTicket(independentReview);
	}
	return {
		sources
		, client
		, clients
		, boundary
		, independentReview
		, load: p=>import(pathToFileURL(join(cwd,p)))
		, /**
		 * Write the Dials project for the selected installer and author.
		 *
		 * @param root - New author project directory.
		 * @param route - Ordinary source or independently reviewed IR.
		 * @param review - Public binding input for the reviewed route.
		 */
		async configure(root,route,review){
			assert.ok(dialsRoutes.includes(route));const cfg={...config,targets: {[target]: target==="cpan"?{module: name,version: "0.001"}:{name,version: "1.0.0"}}};
			if(target==="cpan"&&route==="reviewed-ir")assert.equal(sha256(canonicalJson(review)),perlDialsReviewSha);
			await mkdir(root);for(const [name,b] of Object.entries(files))await writeFile(join(root,name),b,{flag: "wx"});
			if(route==="reviewed-ir")
			{dialsSites(review,target);delete cfg.exports;await writeFile(join(root,"dials.binding-ir.json"),canonicalJson(review),{flag: "wx"});}
			else assert.equal(review,undefined);
			await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});return cfg;}
	};
}
