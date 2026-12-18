/** @file Read the public C ABI, C++ facade, and generated Perl record classes that were actually installed. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

const prefix="owned_checked_records_",c=name=>prefix+name;
const one=xs=>{assert.equal(xs.length,1);return xs[0];};
const holder=c("ticket_t")+" holder;",claimFields=[holder,"mpz_srcptr quota;"];
const grantFields=[holder,"mpz_srcptr weight;","mpz_srcptr limit;"];
const callback=c("transfer_with_claim_callback_argument1_t_host"),claim=c("claim_t");
const normalize=s=>s.trim().replace(/\s+/gu," ");
/**
 * Read exactly one generated public struct without treating forward declarations as layouts.
 *
 * @param s - Header text.
 * @param name - Type name chosen by this verifier.
 */
function fields(s,name)
{
	const re=new RegExp("^struct "+name+" \\{\\n([\\s\\S]*?)^\\};","gmu");
	return one([...s.matchAll(re)]).at(1).trim().split("\n").map(normalize);
}
/**
 * Match a C declaration including result direction, session and owner slots.
 *
 * @param s - Installed C header.
 * @param name - Export name without the package prefix.
 * @param args - Exact arguments between session and owner.
 */
function declaration(s,name,args)
{
	const lines=s.split("\n").filter(line=>line.startsWith(c("status")+" "+c(name)+"("));
	const actual=normalize(one(lines));
	const rest=[c("session")+" *session",...args,c("result")+" **owner"].join(", ");
	assert.equal(actual,c("status")+" "+c(name)+"("+rest+");");return actual;
}
/**
 * Reject opaque or substituted callback values: both sides must point to the proof-free Claim record.
 *
 * @param bytes - C ABI header from inside the original archive.
 * @param full - Whether the author exported callbacks and checked record inputs.
 */
export function checkOwnedNativeC(bytes,full)
{
	const s=bytes.toString();assert.deepEqual(fields(s,claim),claimFields);
	const signatures={};
	signatures.input=declaration(s,"serial",[c("ticket_t")+" a0","mpz_srcptr *out"]);
	signatures.result=declaration(s,"new_ticket",["mpz_srcptr a0",c("scalar_string_t")+" a1",c("ticket_t")+" *out"]);
	signatures.claimFor=declaration(s,"claim_for",[c("ticket_t")+" a0",c("value_160ce821a84f6887bbfd_t")+" *out"]);
	if(full)
	{
		assert.deepEqual(fields(s,c("grant_t")),grantFields);
		assert.deepEqual(fields(s,c("booking_t")),[holder,c("window_t")+" const *window;"]);
		signatures.echo=declaration(s,"echo_claim",[claim+" const * a0",claim+" *out"]);
		signatures.cb=declaration(s,"with_claim_callback",[claim+" const * a0",callback+" const * a1",claim+" *out"]);
		const body=one(s.split("typedef struct "+callback+" {\n").slice(1)).split("\n} "+callback+";")[0].trim().split("\n").map(normalize);
		const call=c("status")+" (*call)(void *context, "+c("session")+" *session, "+claim+" const * a0, "+claim+" *out, "+c("result")+" **owner);";
		assert.deepEqual(body,[call,"void *context;",c("transfer_with_claim_callback_argument1_t")+" closure;",claim+" const *recovery;"]);
		signatures.callback=call;
	}
	else for(const absent of ["with_claim_callback","echo_claim","echo_grant","claim_closure"]) assert.ok(!s.includes(c(absent)+"("));
	return {header: sha256(bytes),claim: claimFields,grant: full?grantFields:null,signatures};
}
/**
 * Check the public template constraints and value members rather than inferring a C++ signature from the C header.
 *
 * @param headers - Original wrapper, conversions, and values header bytes.
 * @param full - Whether the full API is installed.
 */
export function checkOwnedNativeCpp(headers,full)
{
	const {api,conversions,values}=headers,s=api.toString(),v=values.toString();
	assert.ok(s.includes('#include "owned_checked_records-conversions.hpp"'));
	assert.ok(conversions.includes('#include "owned_checked_records-values.hpp"'));
	const members=(name,data)=>assert.deepEqual(fields(v,name),[...data,"friend bool operator==(const "+name+"&, const "+name+"&);"]);
	members("Claim",["Ticket holder{};","Nat quota{};"]);
	const sig=needle=>assert.equal(s.split("\n").filter(l=>l===needle+" {").length,1,needle);
	sig("inline Nat serial(const Ticket& a0)");sig("inline Ticket new_ticket(const Nat& a0, const std::string& a1)");
	sig("inline Value160ce821a84f6887bbfd claim_for(const Ticket& a0)");
	let callbackType=null;
	if(full)
	{
		members("Grant",["Ticket holder{};","Nat weight{};","Nat limit{};"]);members("Booking",["Ticket holder{};","Window window{};"]);
		const sigLine="inline Claim with_claim_callback(const Claim& a0, F1&& a1)";
		sig(sigLine);
		const matched=one([...s.matchAll(/requires \(detail::(OwnedCallback\d+)<F1>\)\ninline Claim with_claim_callback\(/gu)])[1];
		const block=one(s.split("template<class F> concept "+matched+" = ").slice(1)).split("\n  });")[0];
		assert.ok(block.includes("&& requires(F& function, const Claim& a0) {"));
		assert.ok(block.includes("{ std::invoke(owned_function(function), a0) } -> std::same_as<Claim>;"));
		callbackType=matched;
	}
	else assert.doesNotMatch(s,/inline .*\b(with_claim_callback|echo_claim|claim_closure)\(/u);
	return {api: sha256(api),conversions: sha256(conversions),values: sha256(values),callbackType};
}
/**
 * Check the Perl constructor's exact field allowlist and its actual accessors, separately from POD.
 *
 * @param bytes - The installed CPAN component module.
 * @param full - Whether Grant and Booking belong to this API.
 */
export function checkOwnedPerlRecords(bytes,full)
{
	const s=bytes.toString().split(/^=(?:pod|head1)\b/mu)[0],sections=s.split(/^package /mu);
	const record=(name,want)=>{
		const ns="LeanBridge::OwnedCheckedRecords::"+name;
		const block=one(sections.filter(b=>b.startsWith(ns+";\n")));
		const required=one([...block.matchAll(/my @required = qw\(([^)]*)\);/gu)])[1].split(" ");
		assert.deepEqual(required,want);assert.ok(block.includes("CORE::keys(%fields) != @required"));
		assert.ok(block.includes("!CORE::exists($fields{$_}) } @required"));
		assert.ok(block.includes("return CORE::bless \\%fields, '"+ns+"';"));
		const names=[...block.matchAll(/^sub (\w+)\b/gmu)].map(m=>m[1]);assert.deepEqual(names,["new",...want]);
		for(const key of want) assert.ok(block.includes("sub "+key+" { $_[0]->{"+key+"} }"));
		return required;
	};
	const claim=record("Claim",["holder","quota"]);
	const grant=full?record("Grant",["holder","weight","limit"]):null;
	const booking=full?record("Booking",["holder","window"]):null;
	if(!full) assert.ok(!sections.some(b=>/^LeanBridge::OwnedCheckedRecords::(?:Grant|Booking);/u.test(b)));
	return {module: sha256(bytes),claim,grant,booking};
}
