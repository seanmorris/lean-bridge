/** @file Bind managed Ticket exchange evidence to distinct resources and real host callbacks. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {createDeterministicZip} from "../../src/release/deterministic-zip.mjs";
import {inspectCorpusWheel} from "../../scripts/lib/candidate-python-corpus.mjs";
import {exchangeBindingHash,exchangeHosts,exchangePlacements,exchangePrograms,exchangeValues,managedExchangeContract} from "../../scripts/lib/candidate-exchange-placements.mjs";
import {portableExchangeCaller,portableExchangeHosts,portableExchangePositions} from "../../scripts/lib/candidate-portable-exchange.mjs";
import {addManagedExchangeCells} from "../../scripts/lib/candidate-managed-exchange-cells.mjs";
import {addPortableExchangeCells} from "../../scripts/lib/candidate-portable-exchange-cells.mjs";
import {checkManagedFieldCalls,fieldFiles,managedFieldSites} from "../../scripts/lib/candidate-managed-fields.mjs";
import {addManagedFieldCells} from "../../scripts/lib/candidate-managed-field-cells.mjs";
import {checkPortableFieldReport,portableFieldFiles,portableFieldSites} from "../../scripts/lib/candidate-portable-fields.mjs";
import {addPortableFieldCells} from "../../scripts/lib/candidate-portable-field-cells.mjs";
import {checkZendPrices} from "../../scripts/lib/candidate-zend-fields.mjs";
import {addZendPriceCells} from "../../scripts/lib/candidate-zend-price-cells.mjs";
import {addPortableCheckedCells} from "../../scripts/lib/candidate-portable-checked-cells.mjs";
import {portableNestedAuthor,portableNestedContract,nestedPortableReviews} from "../../scripts/lib/candidate-portable-nested.mjs";
import {nestedValuesOutput} from "../../scripts/lib/candidate-portable-nested-clients.mjs";
import {qualifyNestedPortableHosts} from "../../scripts/lib/candidate-portable-nested-replay.mjs";
import {addPortableNestedCells} from "../../scripts/lib/candidate-portable-nested-cells.mjs";
import {checkPortableCheckedObservations,portableCheckedClient} from "../../scripts/lib/candidate-portable-checked.mjs";
import {leasedClosureFieldReviewedIr} from "./owned-aggregate-fixture.mjs";

const ir=()=>leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true});
test("standalone nested records add 24 cases, never a second Fin field or a result-only input",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),l=JSON.parse(read("ledger")),name="portable-nested-records",base=new Map();
	for(const h of ["python","ruby","rust"])for(const route of ["ordinary-source","reviewed-ir"])base.set([h,"fin",route,"field"].join("/"),{evidence: "language-fin"});
	const m=new Map(base);assert.equal(addPortableNestedCells(m,l,read),24);assert.equal(m.size,30);assert.throws(()=>addPortableNestedCells(m,l,read));assert.throws(()=>addPortableNestedCells(new Map(),l,read));
	for(const [k,v] of base)assert.deepEqual(m.get(k),v);
	for(const change of [
		x=>{x.routes[3].rows.rust.api=x.routes[0].rows.rust.api;}
		, x=>{x.routes[1].contract.erased="digit";}
		, x=>{x.routes[2].rows.ruby.runs[0].observations[1].outputs[1]="0,0\n";}
		, x=>{x.routes[2].rows.python.runs.pop();}
		, x=>{x.routes[1].rows.python.archive=x.routes[0].rows.python.archive;}
		, x=>{x.routes.pop();}
	]){
		const r=JSON.parse(read(name));change(r);const b=canonicalJson(r),pin={...l.portableNested,sha256: sha256(b)},out=new Map(base);
		assert.throws(()=>addPortableNestedCells(out,{...l,portableNested: pin},n=>n===name?b:read(n)));assert.deepEqual(out,base);
	}
});
test("nested evidence requires the same host on all four separate installations",()=>{
	const hosts=["python","ruby","rust"],fixture=()=>["full","result-only"].flatMap(mode=>["ordinary","reviewed"].map(route=>{
		const id=route+"/"+mode,rows=Object.fromEntries(hosts.map(h=>[h,{runs: [h]}]));rows.rust.vendor="closure";
		return {mode,route,tree: id,model: id,receipt: id,comparison: id,archives: hosts.map(h=>[{sha256: id+h}]),review: mode,contract: mode,sourceSet: "source",tools: {},rows,unavailable: []};
	}));
	const good=fixture();assert.deepEqual(qualifyNestedPortableHosts(good,"success"),hosts);assert.throws(()=>qualifyNestedPortableHosts(good.slice(1),"failure"));
	const missing=fixture();delete missing[3].rows.rust.runs;missing[3].unavailable=["rust"];
	assert.deepEqual(qualifyNestedPortableHosts(missing,"failure"),["python","ruby"]);assert.throws(()=>qualifyNestedPortableHosts(missing,"success"));
	for(const mutate of [r=>{r[3]=r[2];},r=>{r[0].archives=r[1].archives;},r=>{r[2].contract="full";},r=>{r[1].unavailable=["python"];},r=>{r[3].rows.rust.vendor="other";}])
	{const r=fixture();mutate(r);assert.throws(()=>qualifyNestedPortableHosts(r,"failure"));}
});
test("a nested output-only package cannot witness constructor rejection or an enclosing input field",()=>{
	const lean=readFileSync(new URL("../fixtures/onboarding/nested-checked-records/NestedCheckedRecords.lean",import.meta.url));
	for(const mode of ["full","result-only"])
	{
		const {review,config}=portableNestedAuthor("ordinary",mode),other=portableNestedAuthor("reviewed",mode);
		assert.deepEqual(review,other.review);assert.equal(sha256(canonicalJson(review)),nestedPortableReviews[mode]);assert.notDeepEqual(config,other.config);
		const contract=portableNestedContract(review,mode,lean);assert.equal(contract.erased,"linked");
		assert.deepEqual(contract.positions,mode==="full"?["checked-record/result","checked-record/parameter","checked-record/field","fin/field","proof/field"]:["checked-record/result"]);
		assert.throws(()=>portableNestedContract(review,mode==="full"?"result-only":"full",lean));
		const bad=structuredClone(review);bad.types.find(t=>t.name==="Packet").source.extensions["lean-lang.org/erased-proofs"].fields=["other"];
		assert.throws(()=>portableNestedContract(bad,mode,lean));assert.throws(()=>portableNestedContract(review,mode,Buffer.from("structure Packet where\n  digit : Nat")));
	}
	assert.equal(nestedValuesOutput,"0,0,1,0,2\n1361129467683753853853498429727072845831,0,1361129467683753853853498429727072845832,0,1361129467683753853853498429727072845833\n");
});
test("portable checked callback evidence adds 36 separate positions without counting versions or refusing returns as data",()=>{
	const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
	const cells=new Map();assert.equal(addPortableCheckedCells(cells,ledger,read),36);
	for(const host of ["python","ruby","rust"])for(const route of ["ordinary-source","reviewed-ir"])
	{
		assert.equal(cells.get([host,"proof",route,"callback-result"].join("/")).evidence,"portable-callback-checked-record");
		assert.equal(cells.has([host,"proof",route,"result"].join("/")),false);
	}
	const blocked=new Map([["rust/subtype/reviewed-ir/callback-result",{evidence: "other"}]]);
	assert.throws(()=>addPortableCheckedCells(blocked,ledger,read));assert.equal(blocked.size,1);
	for(const edit of [r=>{r.routes.reviewed.runs.python.pop();},r=>{r.routes.reviewed.receipt=r.routes.ordinary.receipt;},r=>{r.routes.ordinary.proof.erased="missing";}])
	{
		const name="portable-callback-checked-record",r=JSON.parse(read(name));edit(r);
		const raw=Buffer.from(canonicalJson(r)),next=structuredClone(ledger),empty=new Map();next.portableChecked["callback-checked-record"].sha256=sha256(raw);
		assert.throws(()=>addPortableCheckedCells(empty,next,k=>k===name?raw:read(k)));assert.equal(empty.size,0);
	}
});
test("checked callback receipts distinguish refusal, exact wide return and post-refusal recovery after relocation",()=>{
	for(const [suite,payload] of [["callback-checked-record","record,1,3,1361129467683753853853498429727072845831,1,0,3\n"],["callback-subtype","subtype,1,1361129467683753853853498429727072845831,2,1,3\n"]])
	for(const profile of ["python","ruby","rust"])
	{
		const policy=portableCheckedClient(suite,profile),outputs=[policy.success+":"+policy.checks+"\n",payload];
		const validate=r=>checkPortableCheckedObservations(suite,profile,r),observations=[false,true].map(relocated=>({relocated,outputs: [...outputs]}));
		validate({observations});assert.throws(()=>validate({observations: [observations[0],observations[0]]}));
		for(const wrong of [payload.replace(/136\d+/u,"7"),payload.replace(/,3\n$/u,",2\n"),payload.replace(/,[01],3\n$/u,",9,3\n")])
		{const o=structuredClone(observations);o[1].outputs[1]=wrong;assert.throws(()=>validate({observations: o}));}
	}
});
test("wasm32 callable results must match in both VMs and both loaders at both loading times",()=>{
	const managed=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/managed-fields.json",import.meta.url))),runs=managed.groups.jvm.rows.ordinary.facts.java.runs;
	const rows=runs[0].trimEnd().split("\n").map(s=>s.split(","));
	const result={direct: {baseline: 0},rows,bindingShutdown: [1,0],refreshed: ["42",0]};
	const observations=[];for(const host of ["Node","Chromium"])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
		observations.push({host,mode,loading,result: structuredClone(result)});
	checkZendPrices(observations,true);
	const edits=[
		a=>{a.pop();}
		, a=>{a[7]=a[0];}
		, a=>{a[7].result.rows[2][4]="4294967296";}
		, a=>{a[7].result.rows[1][6]="804";}
		, a=>{a[7].result.bindingShutdown=[0,0];}
		, a=>{a[7].result.refreshed=["42",1];}
	];
	for(const edit of edits)
{const a=structuredClone(observations);edit(a);assert.throws(()=>checkZendPrices(a,true));}
	const payload={...result,direct: {baseline: 0,expired: 0,held: 4,forward: 0,nested: 0,fresh: 0},application: ["42","43","47",["0","2","3","7"]]};delete payload.rows;
	const forwarded=observations.map(row=>({...row,result: structuredClone(payload)}));checkZendPrices(forwarded,false);
	forwarded[6].result.direct.held=0;assert.throws(()=>checkZendPrices(forwarded,false));
});
test("Zend admits sixteen unique positions and rejects conflicting evidence without partial credit",()=>{
	const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
	const cells=new Map();assert.equal(addZendPriceCells(cells,ledger,read),16);
	assert.equal(cells.has("php-wasm/closure/reviewed-ir/result"),false);
	const last=[...cells.keys()].at(-1),blocked=new Map([[last,{evidence: "other"}]]);
	assert.throws(()=>addZendPriceCells(blocked,ledger,read));assert.deepEqual([...blocked.keys()],[last]);
	for(const edit of [r=>{r.groups.fields.records.reviewed.observations.pop();},r=>{r.groups.fields.records.reviewed.receipt=r.groups.fields.records.ordinary.receipt;}])
	{
		const receipt=JSON.parse(read("zend-prices"));edit(receipt);const bytes=Buffer.from(canonicalJson(receipt)),next=structuredClone(ledger);
		next.zendPrices.sha256=sha256(bytes);const empty=new Map();assert.throws(()=>addZendPriceCells(empty,next,k=>k==="zend-prices"?bytes:read(k)));assert.equal(empty.size,0);
	}
});
test("portable fields must pass across all installed floors and agree with the independent managed client",()=>{
	const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
	const donor=JSON.parse(read("portable-exchange")),reference=JSON.parse(read("managed-fields")),r=JSON.parse(read("portable-fields"));
	for(const [host,file] of Object.entries(portableFieldFiles))
	{
		const src=readFileSync(new URL("../../scripts/fixtures/candidate-portable-fields/"+file,import.meta.url),"utf8");
		assert.equal(sha256(src),r.programs[host]);assert.deepEqual(portableFieldSites(host,src),r.positions[host]);assert.throws(()=>portableFieldSites(host,src.replaceAll("retain","drop")));
		const validate=x=>checkPortableFieldReport(x,host,donor,r.programs,reference);validate(r.groups[host]);
		const edits=[
			f=>{f.floors[0].program=sha256("wrong caller");}
			, f=>{f.floors[0].runs.pop();}
			, f=>{f.floors[0].runs=f.floors[0].runs.map(s=>s.replace("42,43,44","42,43,804"));}
			, f=>{f.receipt=r.groups[host].rows.ordinary.receipt+"0";}
			, f=>{
				if(host==="python") f.floors[1]=structuredClone(f.floors[0]);
				else if(host==="ruby") f.floors[0].details.cache=sha256("wrong gem");
				else f.floors[0].details.vendor=sha256("wrong dependency archive");
			}
		];
		for(const edit of edits)
{const rec=structuredClone(r.groups[host]);edit(rec.rows.reviewed);assert.throws(()=>validate(rec));}
	}
});
test("portable fields add eighteen cases atomically and never replace previous evidence",()=>{
	const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url)),ledger=JSON.parse(read("ledger")),cells=new Map();
	assert.throws(()=>addPortableFieldCells(cells,ledger,read));assert.equal(cells.size,0);
	addPortableExchangeCells(cells,ledger,read);const blocked=new Map(cells);blocked.set("rust/closure/reviewed-ir/callback-result",{evidence: "other"});const before=new Map(blocked);
	assert.throws(()=>addPortableFieldCells(blocked,ledger,read));assert.deepEqual(blocked,before);
	assert.equal(addPortableFieldCells(cells,ledger,read),18);assert.equal(cells.size,72);assert.equal(cells.get("python/closure/ordinary-source/field").evidence,"portable-exchange");
});
test("a new consumer job must reference the same managed releases and may not count C# fields twice",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),map=new Map(),raw=read("managed-fields");
	assert.throws(()=>addManagedFieldCells(map,ledger,read));assert.equal(map.size,0);
	addManagedExchangeCells(map,ledger,read);const before=new Map(map);
	assert.equal(addManagedFieldCells(map,ledger,read),36);assert.equal(map.size,96);
	assert.deepEqual(map.get("dotnet/closure/ordinary-source/field"),before.get("dotnet/closure/ordinary-source/field"));
	for(const edit of [
		r=>{r.groups.jvm.rows.reviewed.facts.kotlin.runs[1]=""; }
		, r=>{r.groups.dotnet.rows.ordinary.archive=r.groups.dotnet.rows.reviewed.archive;}
		, r=>{r.positions["php-native"].push("resource/field");}
		, r=>{r.groups.php.rows.ordinary.facts["php-native"].program=r.programs.java;}
	]) {
		const r=JSON.parse(raw);edit(r);const b=Buffer.from(canonicalJson(r)),copy=structuredClone(ledger),exact=new Map(before);
		copy.managedFields.sha256=sha256(b);assert.throws(()=>addManagedFieldCells(exact,copy,k=>k==="managed-fields"?b:read(k)));assert.deepEqual(exact,before);
	}
});
test("a relocated field client must keep the genuine function, reject expired access and report wrapped UInt32 results",()=>{
	const donor=JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/managed-exchange.json",import.meta.url))),p=donor.packed.ordinary;
	const sources={},output="0,43,44,2,2,3,4\n40,43,44,2,42,43,44\n4294967294,43,44,2,0,1,2\n";
	for(const [host,file] of Object.entries(fieldFiles))
	{
		const src=readFileSync(new URL("../../scripts/fixtures/candidate-managed-fields/"+file,import.meta.url),"utf8");sources[host]=sha256(src);
		assert.equal(managedFieldSites(host,src).length,5);assert.throws(()=>managedFieldSites(host,src.replaceAll(/retain/giu,"drop")));
		const t=sha256("test"),f={program: sources[host],compiled: t,runtime: t,composer: t,lock: t,runs: [output,output],modules: "java.base@22.0.2",jars: donor.callers.jvm.facts.ordinary.java.hostFacts.deployed};
		assert.equal(checkManagedFieldCalls(host,f,p,donor,sources).length,3);
		for(const edit of [
			r=>{r.runs.pop();}
			, r=>{r.runs[1]=output.replace("40,43","40,42");}
			, r=>{r.runs=[output,output].map(s=>s.replace("4294967294,43,44,2,0,1,2","4294967294,43,44,2,4294967296,1,2"));}
			, r=>{r.runs=[output,output].map(s=>s.replace(",2,42,43,44",",2,42,43,804"));}
			, r=>{r.program=sha256("different client");}
		]) {
			const r=structuredClone(f);edit(r);assert.throws(()=>checkManagedFieldCalls(host,r,p,donor,sources));
		}
	}
});
test("portable ledger distinguishes Python floors, both Rust locations, and the exact vendored closure",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),raw=read("portable-exchange"),cells=new Map();
	assert.equal(addPortableExchangeCells(cells,ledger,read),54);assert.ok(!cells.has("python/resource/ordinary-source/field"));
	for(const edit of [
		r=>r.callers.python.facts.ordinary.python.floors.pop()
		, r=>{r.vendor.ordinary.archive=sha256("other Cargo closure");}
		, r=>{r.callers.rust.facts.reviewed.rust.floors[0].rustTicket.second="missing"; }
		, r=>{r.callers.ruby.facts.reviewed.ruby.floors[0].ticketOwnership[6]=1;}
		, r=>{r.callers.python.facts.ordinary.python.observer=r.callers.python.facts.ordinary.python.program;}
		, r=>{r.callers.rust.facts.ordinary.rust.positions.push("resource/field");}
	]) {
		const r=JSON.parse(raw);edit(r);const b=Buffer.from(canonicalJson(r)),copy=structuredClone(ledger),exact=new Map();
		copy.portableExchange.sha256=sha256(b);assert.throws(()=>addPortableExchangeCells(exact,copy,()=>b));assert.equal(exact.size,0);
	}
});
test("managed ledger atomically admits exactly the caller positions in both original releases",()=>{
	const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),raw=read("managed-exchange"),exact=new Map();
	assert.equal(addManagedExchangeCells(exact,ledger,read),60);
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		assert.ok(exact.has("dotnet/closure/"+route+"/field"));assert.ok(!exact.has("php-native/closure/"+route+"/field"));
		assert.ok(!exact.has("kotlin/resource/"+route+"/field"));assert.ok(exact.has("java/resource/"+route+"/callback-result"));
	}
	for(const change of [
		r=>{r.callers.jvm.facts.reviewed.kotlin.observations.values.firstTicket=42;}
		, r=>{r.callers.dotnet.facts.reviewed.dotnet.program=r.callers.php.facts.reviewed["php-native"].program;}
		, r=>{r.callers.php.facts.ordinary["php-native"].positions.push("resource/field");}
		, r=>{r.callers.jvm.facts.reviewed.java.archive=r.callers.jvm.facts.ordinary.java.archive;}
		, r=>{r.pins.ordinary=r.pins.reviewed;}
		, r=>{r.callers.jvm.reports.ordinary=r.callers.jvm.reports.reviewed;}
	]) {
		const r=JSON.parse(raw);change(r);const altered=Buffer.from(canonicalJson(r)),copy=structuredClone(ledger),empty=new Map();
		copy.managedExchange.sha256=sha256(altered);copy.managedExchange.uploads=r.pins;
		assert.throws(()=>addManagedExchangeCells(empty,copy,()=>altered));assert.equal(empty.size,0);
	}
});
test("the same wheel cannot attest both the owned and ordinary package formats",async t=>{
	const root=await mkdtemp(join(tmpdir(),"exchange-format-"));t.after(()=>rm(root,{recursive: true}));
	const name="tariff-quotes",module="lean_tariff_quotes",owned="lean-bridge-owned-python-package",body=module+"/__init__.py",source="value = 17\n";
	const receipt=module+"/lean_bridge/package-receipt.json",record="tariff_quotes-1.0.0.dist-info/RECORD";
	const inner=canonicalJson({kind: owned,name,version: "1.0.0",files: {[body]: {sha256: sha256(source),bytes: source.length}}});
	const members={[body]: source,[receipt]: inner},line=(path,s)=>path+",sha256="+Buffer.from(sha256(s),"hex").toString("base64url")+","+Buffer.byteLength(s);
	members[record]=[...Object.entries(members).map(([p,s])=>line(p,s)),record+",,"].join("\n")+"\n";
	for(const [p,s] of Object.entries(members))
	{await mkdir(join(root,dirname(p)),{recursive: true});await writeFile(join(root,p),s,{flag: "wx"});}
	const pack=()=>createDeterministicZip({directory: root,sourceDateEpoch: 315532800}),wheel=await pack();
	assert.equal((await inspectCorpusWheel(wheel,name,module,owned)).inner,sha256(inner));
	await assert.rejects(inspectCorpusWheel(wheel,name,module));await assert.rejects(inspectCorpusWheel(wheel,name,module,"unknown"));
	await writeFile(join(root,body),"value = 18\n");await assert.rejects(inspectCorpusWheel(await pack(),name,module,owned));
});
const program=h=>readFileSync(new URL("../fixtures/"+exchangePrograms[h],import.meta.url),"utf8");
test("the manufactured Ticket, callback reply and serial result are three distinct positions",()=>{
	assert.match(exchangeBindingHash(ir()),/^[a-f0-9]{64}$/u);
	const wrong=ir();wrong.schemaVersion=3;assert.throws(()=>exchangeBindingHash(wrong));
	assert.equal(managedExchangeContract(ir()).make,"lean:Owned.newTicket");
	for(const change of [
		(r,d,cb)=>{cb.callable.parameters[0].ownership="copy";}
		, (r,d,cb)=>{cb.callable.result.type={kind: "primitive",name: "uint32"};}
		, (r,d,cb)=>{cb.callable.result.lifetime.scope="call";}
		, (r,d)=>{d.result.type=d.parameters[0].type;}
		, r=>{r.declarations.find(d=>d.name==="newTicket").result.ownership="borrow";}
	]) {
		const r=ir(),d=r.declarations.find(d=>d.name==="exchangeTicket"),cb=r.types.find(t=>t.id===d.parameters[1].type.id);
		change(r,d,cb);assert.throws(()=>managedExchangeContract(r));
	}
});
test("each language must deliver its own public Ticket program, not merely the shared archive",()=>{
	for(const h of exchangeHosts)
	{
		const src=program(h),p=exchangePlacements(h,src);assert.equal(p.length,h==="dotnet"?9:7);assert.ok(!p.includes("resource/field"));
		const serial=h==="dotnet"?"TicketSerial":h==="php-native"?"ticket_serial":"ticketSerial";
		assert.throws(()=>exchangePlacements(h,src.replaceAll(serial,"omitted")));
		assert.throws(()=>exchangePlacements(h,program(h==="java"?"kotlin":"java")));
	}
});
test("JVM exchange receipts require distinct replies, callback recovery and release of borrowed registrations",()=>{
	const obs={baseline: 1,expired: 1,held: 2,forward: 1,nested: 1,ticket42to43: 1,ticket71to72: 1,afterThreadExit: 0,values: {forwarded: 42,afterFailure: 43,calls: 3,firstTicket: 43,secondTicket: 72}};
	assert.equal(exchangeValues("java",obs).closed,0);
	for(const change of [
		v=>{v.values.secondTicket=800;}
		, v=>{v.values.firstTicket=42;}
		, v=>{v.afterThreadExit=1;}
		, v=>{v.held=v.baseline;}
		, v=>{delete v.nested;}
		, v=>{v.values.afterFailure=42;}
	]) {
		const copy=structuredClone(obs);change(copy);assert.throws(()=>exchangeValues("kotlin",copy));
	}
});

const portableFixtures=h=>{
	const [,ext]=portableExchangeHosts[h],file=s=>readFileSync(new URL("../fixtures/structured-types/tariff-"+s+"."+ext,import.meta.url),"utf8");
	return {application: file("application-function"),observer: file("incoming-observer"),tickets: h==="rust"?readFileSync(new URL("../../scripts/fixtures/candidate-ticket-exchange.rs",import.meta.url),"utf8"):file("ticket-application")};
};
test("portable languages require their own Ticket result, callback error, and retained field call",()=>{
	for(const h of Object.keys(portableExchangeHosts))
	{
		const {application,tickets}=portableFixtures(h),p=portableExchangePositions(h,application,tickets);
		assert.deepEqual(p.slice(-2),["closure/field","closure/parameter"]);assert.equal(new Set(p).size,9);assert.ok(!p.includes("resource/field"));
		assert.throws(()=>portableExchangePositions(h,application.replaceAll("906","905"),tickets));
		assert.throws(()=>portableExchangePositions(h,application,tickets.replaceAll("ticket_serial","ignores_ticket")));
	}
});
const trial=h=>{
	const p=portableFixtures(h),[target]=portableExchangeHosts[h],digest=s=>sha256(s),vendor={archive: digest("vendors"),lock: digest("dependencies")},rust=h==="rust",python=h==="python";
	const pkg={archive: digest("shipped "+target),members: 19,requires: []};
	const packed={receipt: digest("release"),binding: digest("binding"),reviewed: null,component: digest("compiled Lean"),tree: digest("tree"),route: "ordinary",packages: {[target]: pkg}};
	const idle=[1,1,1,1,1,1,0],output="transferred=[1, 43, 72, 4294967294]; rejected=4; recovered=4\n";
	const versions=python?["Python 3.11.18","Python 3.12.16"]:rust?["rustc 1.90.0 (1159e78c4 2025-09-14)"]:["ruby 3.3.12 (release)"];
	const all=versions.map(version=>({
		version,tool: digest(version),archive: pkg.archive
		, original: {
			bindingIrSha256: packed.binding
			, reviewedSourceSha256: null
			, componentSha256: packed.component
			, members: 19
			, clientSha256: digest(p.application)
			, observerSha256: digest(p.observer)
			, ...rust?{held: 1,observed: new Array(7).fill(0),dependenciesSha256: vendor.archive,lockSha256: vendor.lock}:{observed: idle,ticketObserved: [...idle],ticketClientSha256: digest(p.tickets),...python?{python: version.split(" ")[1],dependency: null}:{ruby: version}}
		}
		, rustTicket: rust?{program: digest(p.tickets),executable: digest("relocated executable"),lock: digest("client lock"),first: output,second: output}:null
	}));
	return {row: {receipt: packed.receipt,all},check: r=>portableExchangeCaller(h,r,packed,p,vendor)};
};
test("one interpreter, a stale Ticket lease, or an unverified relocated Rust run cannot qualify",()=>{
	for(const h of Object.keys(portableExchangeHosts))
	{
		const {row,check}=trial(h),facts=check(row);assert.equal(facts.host,h);
		const edits=[
			r=>{r.all[0].archive=sha256("other release");}
			, r=>{r.all[0].original.componentSha256=sha256("other binary");}
			, r=>{r.all[0].original.observerSha256=sha256("other source");}
			, ...h==="python"?[r=>r.all.pop(),r=>{r.all[1].tool=r.all[0].tool;},r=>{r.all[0].original.dependency={};}]:[]
			, ...h==="rust"?[r=>{r.all[0].rustTicket.second="";},r=>{r.all[0].original.lockSha256=sha256("wrong closure");},r=>{r.all[0].rustTicket.first=r.all[0].rustTicket.second="transferred=[0, 42, 71, 4294967295]";}]:[r=>{r.all[0].original.ticketObserved[6]=1;},r=>{r.all[0].original.ticketClientSha256=sha256("another caller");}]];
		for(const change of edits)
		{const r=structuredClone(row);change(r);assert.throws(()=>check(r));}
	}
});
