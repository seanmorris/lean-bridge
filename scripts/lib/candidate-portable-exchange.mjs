/** @file Bind each portable Ticket caller to the public API, native library, dependencies and source actually installed. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {managedExchangeContract} from "./candidate-exchange-placements.mjs";
import {openPortableRelease} from "./candidate-language-fin-archives.mjs";

export const portableExchangeHosts={python: ["pypi","py"],ruby: ["rubygems","rb"],rust: ["cargo","rs"]};
export const portableRustSource="b9719e281afab929dfba2ed64ee17c933c9e3d720d3389aa283cbcf08dcef8e5";
const digest=h=>assert.match(h,/^[0-9a-f]{64}$/u),hash=o=>sha256(canonicalJson(o));
const exact=b=>{const o=JSON.parse(b);assert.equal(b.toString(),canonicalJson(o));return o;};
const typing='typing_extensions (<5,>=4.6); python_version < "3.12"';
const names={cargo: "cargo",pypi: "python",rubygems: "rubygems"};
/**
 * Reopen all three packages, independently checking their shared compiled model, ELF and runtime.
 *
 * @param root - Authenticated original package handoff.
 * @param facts - Two identical independently built package observations.
 * @param author - Original author inputs and reviewed contract prepared locally.
 * @param tools - Candidate inventory and package-set reader.
 */
export async function replayPortableExchangePackages(root,facts,author,tools)
{
	const {route,tree,source,reviewed,contract}=author,{receipt,result}=await tools.readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	const {packages,profiles}=receipt;
	assert.deepEqual([result.archives,profiles.length,profiles[0].id,profiles[0].bindingIrSha256,profiles[0].runtimeIdentity],[3,1,"native-library-v1",facts.binding,facts.runtime]);
	assert.deepEqual([facts.tree,facts.src,facts.receiptSha256,receipt.source.treeSha256,facts.packages],[tree,source,result.receiptSha256,tree,packages]);
	assert.deepEqual(packages.map(p=>p.target).sort(),Object.keys(names).sort());
	const rows={},components=new Set(),paths=["package-set-receipt.json","package-set-receipt.json.sha256"];let cargoLock;
	for(const pkg of packages)
	{
		const {target}=pkg,[archive]=pkg.artifacts,{members,base,embedded: m,inner,lock,distribution}=await openPortableRelease(root,pkg,"tariff-quotes","lean_tariff_quotes","lean-bridge-owned-python-package");
		paths.push(archive.path);assert.deepEqual([m.kind,m.ecosystem,m.bindingIrSha256,m.glibcMinimumVersion,m.runtimeIdentity,pkg.runtimeIdentity],["lean-bridge-owned-"+names[target]+"-package",target,facts.binding,"2.38",facts.runtime,facts.runtime]);
		const get=k=>{const b=members.get(k);assert.ok(b,k);return b;},modelRaw=get(base+"component/model.json"),model=exact(modelRaw),ir=exact(get(base+"component/binding-ir.json"));
		assert.equal(sha256(modelRaw),facts.model);assert.equal(model.bindingIrSha256,facts.binding);assert.equal(hashBindingIr(ir),facts.binding);assert.deepEqual(model.bindingIr,ir);
		assert.deepEqual(managedExchangeContract(ir),contract);assert.deepEqual(model.sourceIdentity,m.sourceIdentity);
		assert.equal(m.sourceIdentity.sourceTreeSha256,tree);assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,reviewed);
		assert.equal(m.sourceIdentity.modules.find(v=>v.module==="Owned").source.sha256,source);assert.equal(sha256(get(base+"runtime.json")),facts.runtime);
		const native=exact(get(base+"component/native-component.json")),libs=[...members.keys()].filter(k=>k.endsWith("/"+native.library));assert.equal(libs.length,1);
		const lib=get(libs[0]);assert.deepEqual(lib.subarray(0,4),Buffer.from([127,69,76,70]));const compiled=sha256(lib);assert.equal(compiled,native.nativeLibrary.sha256);
		components.add(compiled);assert.ok(get(libs[0].slice(0,-native.library.length)+"libleanshared.so").length);
		let requires=[];const api={pypi: "lean_tariff_quotes/__init__.py",rubygems: "lib/lean_bridge/tariff_quotes.rb",cargo: "src/lib.rs"}[target];
		if(target==="pypi")
		{
			const meta=get(distribution+".dist-info/METADATA").toString().split("\n\n",1)[0];
			assert.match(meta,/^Requires-Python: >=3\.11$/mu);requires=[...meta.matchAll(/^Requires-Dist: (.+)$/gmu)].map(m=>m[1]);
			assert.ok(!requires.length || (requires.length===1 && requires[0]===typing));
		}
		if(target==="cargo")
		{assert.equal(sha256(lock),facts.vendor.lock);cargoLock=Buffer.from(lock);}
		rows[target]={name: pkg.name,archive: archive.sha256,artifacts: pkg.artifacts,manifest: inner,files: hash(m.files),members: Object.keys(m.files).length,api: {[api]: sha256(get(api))},component: compiled,requires};
	}
	assert.equal(components.size,1);assert.deepEqual(await tools.nativeArtifactPaths(root),paths.sort());
	return {lock: cargoLock,packed: {route,tree,source,reviewed: reviewed===null?null:sha256(reviewed),binding: facts.binding,model: facts.model,runtime: facts.runtime,component: [...components][0],receipt: result.receiptSha256,packages: rows,contract}};
}

const callMarkers={
	python: ["with pass_application_quote(price) as stale:","pass_application_quote(q) as forwarded","with_recovery(lambda _: forwarded, fallback)","assert error is original","make_tariff(900).quote as genuine, pass_application_quote(genuine) as kept","assert kept(6) == 906"]
	, ruby: ["stale = api.pass_application_quote(price)","forwarded = api.pass_application_quote(q)","->(_) { forwarded }","error.equal?(original)","genuine = api.make_tariff(900).quote","kept = api.pass_application_quote(genuine)","genuine.close; raise unless kept.call(6) == 906"]
	, rust: ["let expired = pass_application_quote(price)?","let forwarded = pass_application_quote(&q)?","|_| Ok(forwarded.clone())","assert_eq!(reason.as_ptr(), allocation)","let mut genuine = make_tariff(900)?.quote","let kept = pass_application_quote(&genuine)?","genuine.close(); assert_eq!(kept.call(6)?, 906)"]
};
const ticketMarkers={
	python: ["for serial in (42, 71)","new_ticket(serial + 1) as reply","calls.append(ticket_serial(borrowed))","return reply","result == serial + 1","caught is error","assert calls == [serial]","ticket_serial(fallback) == 800"]
	, ruby: ["[42, 71].each","reply = api.new_ticket(n + 1)","calls << api.ticket_serial(ticket)","\n            reply\n","got == n + 1","error.equal?(sentinel)","unless calls == [n]","api.ticket_serial(fallback) == 800"]
	, rust: ["(u32::MAX, u32::MAX - 1)","Some(new_ticket(expected)?)","ticket_serial(&incoming)?, serial","Ok(reply.take()","actual, expected","Err(marker.clone())","hits.get(), 2","ticket_serial(&input)?, serial"]
};
/**
 * Determine which positions have a public caller, including the Lean closure after releasing the original field.
 *
 * @param host - Language, not package ecosystem.
 * @param application - Pinned public caller.
 * @param tickets - Distinct Ticket exchange program.
 */
export function portableExchangePositions(host,application,tickets)
{
	assert.ok(Object.hasOwn(callMarkers,host));
	for(const [program,markers] of [[application,callMarkers[host]],[tickets,ticketMarkers[host]]])
		for(const marker of markers) assert.ok(program.includes(marker),"Missing "+host+" witness: "+marker);
	return ["resource/parameter","resource/result","resource/callback-parameter","resource/callback-result","callback/result","callback/callback-parameter","callback/callback-result","closure/field","closure/parameter"];
}
/**
 * Authenticate runtime checks, cleanup and distinct transfer and recovery on every required interpreter floor.
 *
 * @param host - Language ID.
 * @param row - Original hosted caller report for one route.
 * @param packed - Independently reopened package set.
 * @param programs - Original application, ownership observer and Ticket program.
 * @param vendor - Independently verified Cargo closure.
 */
export function portableExchangeCaller(host,row,packed,programs,vendor)
{
	const [target]=portableExchangeHosts[host],pkg=packed.packages[target],{application,observer,tickets}=programs;
	const positions=portableExchangePositions(host,application,tickets),ruby=host==="ruby",rust=host==="rust",python=host==="python";
	const program=sha256(application),ticket=sha256(tickets),count=python?2:1,idle=[1,1,1,1,1,1,0];if(rust) assert.equal(ticket,portableRustSource);
	assert.equal(row.receipt,packed.receipt);assert.equal(row.all.length,count);
	const floors=row.all.map(({version,tool,archive,original: o,rustTicket: r},i)=>{
		digest(tool);assert.equal(archive,pkg.archive);assert.deepEqual([o.bindingIrSha256,o.reviewedSourceSha256,o.componentSha256,o.members,o.clientSha256,o.observerSha256],[packed.binding,packed.reviewed,packed.component,pkg.members,program,sha256(observer)]);
		if(rust)
		{
			assert.equal(version,"rustc 1.90.0 (1159e78c4 2025-09-14)");assert.ok(Number.isSafeInteger(o.held) && o.held>0);
			assert.deepEqual(o.observed,[0,0,0,0,0,0,0]);assert.deepEqual([o.dependenciesSha256,o.lockSha256],[vendor.archive,vendor.lock]);
			assert.equal(r.program,ticket);digest(r.executable);digest(r.lock);
			const output="transferred=[1, 43, 72, 4294967294]; rejected=4; recovered=4\n";assert.deepEqual([r.first,r.second],[output,output]);
		}
		else
		{
			assert.equal(r,null);assert.deepEqual(o.observed,idle);assert.deepEqual(o.ticketObserved,idle);assert.equal(o.ticketClientSha256,ticket);
			if(ruby)
			{assert.match(version,/^ruby 3\.3\.12 /u);assert.equal(o.ruby,version);}
			else
			{
				assert.equal(o.python,["3.11.18","3.12.16"][i]);assert.equal(version,"Python "+o.python);
				if(i || !pkg.requires.length) assert.equal(o.dependency,null);
				else
				{
					const d=o.dependency;assert.deepEqual([d.name,d.version,d.archive,d.sha256],["typing_extensions","4.16.0","typing_extensions-4.16.0-py3-none-any.whl","481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8"]);
					assert.ok(Number.isSafeInteger(d.bytes) && d.bytes>0);
				}
			}
		}
		return {version,tool,ownership: o.observed,ticketOwnership: o.ticketObserved??null,dependency: o.dependency??null,held: o.held??null,rustTicket: r};
	});
	assert.equal(new Set(floors.map(f=>f.tool)).size,count);return {host,route: packed.route,tree: packed.tree,receipt: packed.receipt,archive: pkg.archive,positions,program,observer: sha256(observer),ticket,floors};
}
