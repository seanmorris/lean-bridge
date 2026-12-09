/** @file Bind Ruby worker observations to the original gem, peer and candidate callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";

export const rubyWorkerRoutes=["ordinary","reviewed","peer"];
const trees=[
	"17e7dc515b0c3d999c188ea2aa0c6667d92a012ef93dc47e795156f3b905a31e"
	, "df72f912d3730191338256e60f9e0cd181432260295016004ca0a40af29972f9"
	, "d82767dae9b7e29b70058824f3fbd4c9569c56ab321e5e55938a2ce39bf1dcbc"
];
const api="e0484120bb78c8385ac6358f9a6bbe3136e93ed5a1a9789c60325ccce75abe13";
const peerApi="e97cf8a8af2e8ec57ce603bc95ef153cb977799ff7c9bc5fdb2d6649ccf6b71d";
const positions=["parameter","result","callback-parameter","callback-result"];
const identityLine="Ruby worker: export argument/result, callback argument/distinct result, peer mutation, invalid reply, zero host roots";
const policy=["forward","reverse"].flatMap(order=>["catch","propagate"].map(mode=>
	"Ruby worker: "+order+" "+mode+", sole owner 23->42 then collected, nested fatal, dispatch 1/1, live=0"));
const paths=[
	"LICENSE"
	, ...["ruby-host-workers","installed-ruby-worker-gems","ruby-host-object-positions"].map(s=>"tests/helpers/"+s+".mjs")
	, ...["Workshop.lean","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json","lean-toolchain"].map(s=>"tests/fixtures/ruby-host-meter/"+s)
	, ...["Workers.lean","consumer.rb","private-tokens.rb","identity-positions.rb","error-policy.rb"].map(s=>"tests/fixtures/ruby-host-workers/"+s)
];
/**
 * Check the files that build the two primary gems and exercise their installed callers.
 *
 * @param read - Reader for the immutable candidate inputs.
 */
export const checkRubyWorkerSources=async read=>{
	const digests={};
	for(const path of paths) digests[path]=sha256(await read(path));
	assert.equal(sha256(canonicalJson(digests)),"ca439359c125cd06368c178a3476972f837f5fac0d58f01a211c0c1520b66beb");
	return digests;
};
// Read named payloads without unpacking untrusted archive paths onto the filesystem.
const member=(file,path)=>execFileSync("bash",["-o","pipefail","-c",'tar -xOf "$1" data.tar.gz | tar -xzOf - "$2"',"ruby-gem",file,path],{maxBuffer: 4<<20});
/**
 * Compare the archive's installed manifest and binding against a specific authoring route.
 *
 * @param dir - Original package handoff with public binding and host selection.
 * @param route - Ordinary, reviewed or peer authoring route.
 */
export const readRubyWorkerPackage=async(dir,route)=>{
	assert.ok(rubyWorkerRoutes.includes(route));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const name=route==="peer"?"workshop-peer":"workshop",version="1.0.0";
	const [pkg]=receipt.packages,[profile]=receipt.profiles;
	assert.equal(receipt.packages.length,1);assert.equal(receipt.profiles.length,1);
	const source=trees[rubyWorkerRoutes.indexOf(route)],publicIr=route==="peer"?peerApi:api;
	assert.deepEqual(receipt.source,{treeSha256: source});
	assert.deepEqual(receipt.component,{id: name+"@"+version,name,version});
	assert.equal(pkg.name,name);assert.equal(pkg.version,version);assert.equal(pkg.ecosystem,"rubygems");
	assert.equal(pkg.target,"rubygems");assert.equal(pkg.profile,"native-ruby-host-v1");assert.equal(profile.id,pkg.profile);
	assert.equal(pkg.role,"component");assert.equal(pkg.runtimeDelivery,"embedded");assert.deepEqual(pkg.requires,[]);
	assert.equal(pkg.artifacts.length,1);const [archive]=pkg.artifacts;
	assert.equal(archive.path,"archives/"+name+"-"+version+"-x86_64-linux.gem");
	assert.equal(profile.runtimeIdentity,pkg.runtimeIdentity);const file=join(dir,archive.path);
	const raw=await readFile(join(dir,"binding-ir.json")),ev=JSON.parse(await readFile(join(dir,"host-export-evidence.json")));
	assert.equal(sha256(raw),publicIr);assert.equal(ev.sourceTreeSha256,source);
	assert.equal(ev.reviewedSourceSha256,route==="reviewed"?publicIr:null);assert.equal(ev.selection.rubyTaskObjects,true);
	const inner=JSON.parse(member(file,"lean-bridge/package-receipt.json"));
	assert.equal(inner.kind,"lean-bridge-native-ruby-host");assert.equal(inner.profile,pkg.profile);
	assert.equal(inner.name,name);assert.equal(inner.version,version);assert.equal(inner.ruby,"3.3");
	assert.equal(inner.sourceTreeSha256,source);assert.equal(inner.runtimeIdentity,pkg.runtimeIdentity);
	assert.equal(inner.bindingIrSha256,profile.bindingIrSha256);
	assert.deepEqual(inner.files["lean-bridge/binding-ir.json"],{bytes: raw.length,sha256: publicIr});
	assert.deepEqual(member(file,"lean-bridge/binding-ir.json"),raw);
	const receiptSha256=result.receiptSha256,runtime=pkg.runtimeIdentity,bindingIr=profile.bindingIrSha256;
	return {name,version,receiptSha256,archive,runtime,source,bindingIr,publicIr};
};
const role=r=>({name: r.name,receipt: r.receiptSha256,archive: r.archive.sha256,runtime: r.runtime,bindingIr: r.bindingIr,source: r.source});
/**
 * Bind object identity and error policy observations to the actual pair of installed gems.
 *
 * @param route - Primary gem's authoring route.
 * @param releases - Verified package identities for all three gems.
 * @param pos - Original installed object-position report.
 * @param errors - Original installed error-policy report.
 * @param sources - Verified caller fingerprints from the candidate.
 */
export const checkRubyWorkerObservations=(route,releases,pos,errors,sources)=>{
	assert.ok(["ordinary","reviewed"].includes(route));
	const r=releases[route],peer=releases.peer;
	assert.equal(r.runtime,peer.runtime);assert.notEqual(r.source,peer.source);assert.notEqual(r.archive.sha256,peer.archive.sha256);
	assert.deepEqual(pos,{route,primary: r,peer,fixtureSha256: sources["tests/fixtures/ruby-host-workers/identity-positions.rb"],positions,observations: [identityLine]});
	const pair=[{...role(r),reviewed: route==="reviewed"?r.publicIr:null},{...role(peer),reviewed: null}];
	const clientSha256=sources["tests/fixtures/ruby-host-workers/error-policy.rb"];
	assert.deepEqual(errors,{route,clientSha256,policy,releases: pair});
};
/**
 * Require terminal TAP and exactly one successful diagnostic for every required client.
 *
 * @param tap - Original TAP stdout from one installed exercise.
 * @param kind - Full worker client suite or object-position replay.
 * @param releases - Independently verified archives.
 */
export const checkRubyWorkerTap=(tap,kind,releases)=>{
	assert.ok(["build","positions"].includes(kind));
	const lines=tap.toString().trimEnd().split(/\r?\n/u);
	assert.equal(lines[0],"TAP version 13");assert.ok(lines.includes("1..1"));
	for(const item of ["tests 1","pass 1","fail 0","cancelled 0","skipped 0","todo 0"])
		assert.equal(lines.filter(s=>s==="# "+item).length,1);
	const title=kind==="positions"?"original Ruby gems preserve distinct application objects in four positions":"compiled gems preserve Ruby classes and failures across workers, cursors and two binding scopes";
	assert.deepEqual(lines.filter(s=>/^(?:not )?ok \d+\b/u.test(s)),["ok 1 - "+title]);
	const markers=[];
	if(kind==="build") for(const route of rubyWorkerRoutes)
	{
		const r=releases[route];markers.push(route+" "+r.archive.sha256+" "+r.archive.bytes+" bytes; IR "+r.publicIr);
	}
	for(const route of ["ordinary","reviewed"])
	{
		if(kind==="positions") markers.push(route+": "+releases[route].receiptSha256+"; "+identityLine);
		else
		{
			const consumer="Ruby worker: class identity, typed/IO/callback failures, stale scopes, peer retirement, zero live identities";
			const tokens="Ruby worker: native peer/generation isolation and abandoned-token cleanup passed";
			for(const s of [consumer,tokens,...policy,identityLine]) markers.push(route+" "+s);
		}
	}
	for(const s of markers) assert.equal(lines.filter(line=>line==="# "+s).length,1,s);
};
