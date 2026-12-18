/** @file Separate application functions and leased Ticket resources at the actual installed call sites. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {validateOwnedAggregateBindingIr} from "../../src/binding-ir/contract.mjs";
import {applicationContract} from "./candidate-application-callback.mjs";

export const exchangeHosts=["dotnet","php-native","java","kotlin"];
export const exchangeTargets={dotnet: "nuget","php-native": "php-native",java: "maven",kotlin: "maven"};
export const exchangePrograms={dotnet: "structured-types/tariff-application.cs","php-native": "structured-types/tariff-application.php",java: "jvm-tariff/JavaApplication.java",kotlin: "jvm-tariff/KotlinApplication.kt"};
const placements=["resource/parameter","resource/result","resource/callback-parameter","resource/callback-result","callback/result","callback/callback-parameter","callback/callback-result"];
const only=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Hash the validated ownership-aware v4 contract, which the ordinary v3 reader must reject.
 *
 * @param ir - Exact original IR embedded in the installed archive.
 */
export function exchangeBindingHash(ir)
{
	validateOwnedAggregateBindingIr(ir);return sha256(canonicalizeJsonValue(ir));
}
/**
 * Inspect the four resource positions; exchangeTicket returns an integer, not a Ticket.
 * The resource result comes from newTicket. The chooser returns a forwarded application function.
 *
 * @param ir - Installed component IR (or independent author IR during preflight).
 */
export function managedExchangeContract(ir)
{
	const application=applicationContract(ir),decl=n=>only(ir.declarations.filter(d=>d.id==="lean:Owned."+n && d.source.declaration==="Owned."+n));
	const make=decl("newTicket"),serial=decl("ticketSerial"),exchange=decl("exchangeTicket");
	const ticket={kind: "named",id: "lean:Owned.Ticket"},uint={kind: "primitive",name: "uint32"};
	const type=r=>only(ir.types.filter(t=>t.id===r.id));assert.equal(type(ticket).kind,"resource");assert.equal(type(ticket).representation,"identity");
	const site=(s,t,o,l)=>assert.deepEqual([s.type,s.ownership,s.lifetime?.scope],[t,o,l]);
	assert.deepEqual(make.parameters.map(p=>p.type),[uint]);site(make.result,ticket,"lease","explicit");
	site(only(serial.parameters),ticket,"borrow","call");assert.deepEqual(serial.result.type,uint);
	assert.equal(exchange.parameters.length,2);site(exchange.parameters[0],ticket,"borrow","call");
	const cb=exchange.parameters[1],call=type(cb.type);site(cb,cb.type,"borrow","call");assert.equal(call.kind,"callback");
	site(only(call.callable.parameters),ticket,"borrow","call");site(call.callable.result,ticket,"lease","explicit");
	assert.deepEqual(exchange.result.type,uint);
	return {application,resource: ticket.id,make: make.id,serial: serial.id,exchange: exchange.id,callback: call.id};
}

const witnesses={
	java: ["Api.newTicket(n+1)","Ownership.check(Api.ticketSerial(t)==n);return reply;","returned==n+1 && hits[0]==1","Api.ticketSerial(fallback)==800 && Api.ticketSerial(input)==n","stale(expired);","Api.visitApplicationQuote(price,(q,n)->","Api.passApplicationQuote(q.asCallback())","choose=ignored->f;","Api.stagedQuote(OwnedCallbacks.withRecovery(choose,fallback)","e==failure"]
	, kotlin: ["Api.newTicket(n+1)","check(Api.ticketSerial(t)==n); reply","returned==n+1 && hits==1","Api.ticketSerial(fallback)==800L && Api.ticketSerial(input)==n","Api.passApplicationQuote(price).use { stale(it) }","Api.visitApplicationQuote(price,{q,n ->","Api.passApplicationQuote(q.asCallback())","choose=StagedQuoteArgument0ClosureCallback { f }","Api.stagedQuote(OwnedCallbacks.withRecovery(choose,fallback)","exceptionOrNull()===failure"]
	, dotnet: ["Api.NewTicket(n+1)","Check(Api.TicketSerial(t) == n); return reply;","== n+1 && hits == 1","Api.TicketSerial(input) == n && Api.TicketSerial(fallback) == 800","Expired(expired,10)","Api.VisitApplicationQuote(price,(q,n)","Api.PassApplicationQuote(q.AsCallback)","reply = _ => live;","Api.StagedQuote(OwnedCallbacks.WithRecovery(reply,fallback)","ReferenceEquals(e,original)"]
	, "php-native": ["new_ticket($n+1)","ticket_serial($t) === $n); return $reply;","$result === $n+1 && $hits === 1","ticket_serial($input) === $n && ticket_serial($recovery) === 800","$stale($expired);","visit_application_quote($price, function($q,$n)","pass_application_quote($q)","fn($unused) => $live","staged_quote(with_recovery(","$e !== $failure"]
};

/**
 * Match the positive, failure and recovery observations to this specific source language.
 *
 * @param host - Installed host identifier.
 * @param source - Original public client tied to the observed executable.
 */
export function exchangePlacements(host,source)
{
	assert.ok(exchangeHosts.includes(host));
	for(const marker of witnesses[host]) assert.ok(source.includes(marker),"Missing "+host+" Ticket exchange witness: "+marker);
	const result=[...placements];
	if(host==="dotnet")
	{
		for(const marker of ["Api.MakeTariff(900).Quote","Api.PassApplicationQuote(source.AsCallback)","source.Dispose(); Check(kept.Invoke(6) == 906);"]) assert.ok(source.includes(marker));
		result.push("closure/field","closure/parameter");
	}
	return result;
}

/**
 * Verify the observer's ownership counts and original failure recovery, independent of timing.
 *
 * @param host - Exact language caller.
 * @param value - Emitted checkpoints and observed public results.
 */
export function exchangeValues(host,value)
{
	const jvm=host==="java" || host==="kotlin",net=host==="dotnet";
	assert.ok(jvm || net || host==="php-native");const end=host==="php-native"?"afterShutdown":"afterThreadExit";
	const {held,values,...rest}=value,keys=["baseline","expired","forward","nested",...jvm?["ticket42to43","ticket71to72"]:["ticket42","ticket71"],...net?["fresh"]:[],end];
	assert.deepEqual(Object.keys(rest).sort(),keys.sort());assert.ok(Number.isSafeInteger(held) && held>rest.baseline);
	assert.ok(Number.isSafeInteger(rest.baseline) && (jvm?rest.baseline>=0:rest.baseline===1));
	for(const k of keys) assert.equal(rest[k],k===end?0:rest.baseline,k);
	if(jvm) assert.deepEqual(values,{forwarded: 42,afterFailure: 43,calls: 3,firstTicket: 43,secondTicket: 72});
	else if(!net) assert.deepEqual(values,{forwarded: 42,after: 43,trace: [0,2,3],replies: [43,72]});
	else assert.equal(values,undefined);
	return {baseline: rest.baseline,held,closed: rest[end],values: values??null};
}

/**
 * Match an installed host's report to the package-set entry opened by the independent verifier.
 *
 * @param host - Target host (the JVM package has two independent programs).
 * @param row - Exact original report for one authoring route.
 * @param packed - Closed archive and author metadata for the route.
 * @param program - Read original immutable fixture by path relative to tests/fixtures.
 */
export function exchangeCaller(host,row,packed,program)
{
	const {route,tree,binding,source,runtime,component,reviewed,receipt,packages}=packed,pkg=packages[exchangeTargets[host]];
	assert.equal(row.route,route);assert.equal(row.receiptSha256,receipt);assert.equal(row.bindingIrSha256,binding);assert.equal(row.runtimeIdentity,runtime);assert.equal(row.reviewedSourceSha256,reviewed);
	const src=program(exchangePrograms[host]),sourceHash=sha256(src),positions=exchangePlacements(host,src);
	const fieldDigest=k=>assert.match(k,/^[a-f0-9]{64}$/u);let observations,hostFacts;
	if(host==="java" || host==="kotlin")
	{
		const java=host==="java",label=host+"Application";assert.equal(row.leanSourceSha256,source);
		assert.deepEqual(row.archives,pkg.artifacts);assert.match(row.modules.trim(),/^java\.base@22\.0\.2$/u);
		assert.deepEqual(Object.keys(row.results).sort(),["javaApplication","kotlinApplication"]);assert.deepEqual(Object.keys(row.compiled).sort(),Object.keys(row.results).sort());
		const n=java?"JavaApplication.java":"KotlinApplication.kt";assert.equal(row.sources[n],sourceHash);
		for(const name of ["jvm-tasks/Observe.java","jvm-tariff/Ownership.java"]) assert.equal(row.sources[name.split("/").at(-1)],sha256(program(name)));
		for(const n of ["tariff-quotes-1.0.0.jar","kotlin-stdlib-2.2.0.jar","annotations-13.0.jar"]) fieldDigest(row.deployed[n]);
		assert.equal(row.deployed["tariff-quotes-1.0.0.jar"],pkg.archive);assert.equal(Object.keys(row.deployed).length,3);fieldDigest(row.compiled[label]);
		observations=exchangeValues(host,row.results[label]);hostFacts={compiled: row.compiled[label],modules: row.modules.trim(),deployed: row.deployed};
	}
	else if(host==="dotnet")
	{
		assert.equal(row.sourceSha256,source);assert.equal(row.componentSha256,component);assert.deepEqual(row.archive,pkg.artifacts[0]);
		const observer=program("structured-types/tariff-incoming-observer.cs");assert.equal(row.applicationSha256,sourceHash);
		assert.equal(row.observerSha256,sha256(observer));assert.equal(row.clientSha256,sha256("#define DIRECT_TICKETS\n"+src+"\n"+observer));fieldDigest(row.assemblySha256);
		observations=exchangeValues(host,row.counts);hostFacts={compiled: row.assemblySha256,client: row.clientSha256,observer: row.observerSha256};
	}
	else
	{
		assert.equal(row.leanSourceSha256,source);assert.equal(row.componentSha256,component);assert.deepEqual(row.artifacts,pkg.artifacts);
		assert.deepEqual(row.sources,{"tariff-application.php": sourceHash,"tariff-application-observer.php": sha256(program("structured-types/tariff-application-observer.php"))});
		assert.equal(row.observations.length,1);const [o]=row.observations;assert.match(o.php,/^8\.\d+\.\d+/u);fieldDigest(o.interpreterSha256);fieldDigest(row.lockSha256);
		observations=exchangeValues(host,{...o.counts,values: o.values});hostFacts={php: o.php,interpreter: o.interpreterSha256,composer: row.composerVersion,lock: row.lockSha256};
	}
	return {host,route,tree,receipt,archive: pkg.archive,positions,program: sourceHash,observations,hostFacts};
}
