/** @file Bind each downstream observation to an exact SDK, its original public program and the loader's actual choice. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const signatureImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
/**
 * Identify the expected negative signature case for this profile.
 *
 * @param family - Signature family exercised by the application.
 * @param profile - Selected host and toolchain profile.
 * @param test - Original downstream test input.
 */
export function signatureNegative(family,profile,test)
{
	assert.ok(["optional-parameter","direct-proof-erasure","dependent-fin"].includes(family));
	if(family==="dependent-fin")return null; // The unchanged public program exercises invalid bounds itself.
	const cpp=profile==="cpp",wit=profile==="wit-wasi";
	if(family==="optional-parameter"&&!cpp)return null;
	const tag=family==="optional-parameter"?"const cppNullSource = ":wit?"const negativeSource = ":"const negativeSource = profile => ";
	const parts=test.toString().split(tag);assert.equal(parts.length,2);
	const section=parts[1].split("\n\n")[0],literals=[...section.matchAll(/\x60([^\x60]*)\x60/gu)].map(x=>x[1]);
	assert.equal(literals.length,family==="direct-proof-erasure"&&!wit?2:1);
	const raw=literals[literals.length===2&&cpp?1:0];assert.ok(raw.startsWith("#include")&&raw.endsWith("\n")&&!raw.includes("${"));
	return raw.replaceAll("\\\\","\\");
}
/**
 * Verify the installed signature application against its producer and original test.
 *
 * @param family - Signature family exercised by the application.
 * @param cert - Producer certificate for the selected release.
 * @param row - Recorded observations for one author route.
 * @param record - Recorded stock installation.
 * @param test - Original downstream test input.
 */
export function checkSignatureApplication(family,cert,row,record,test)
{
	const {application: a}=record;
	assert.deepEqual([record.schemaVersion,record.family,record.product,record.hosted,record.producer,record.image],[1,family,cert.product,cert.hosted,sha256(canonicalJson(cert)),signatureImage]);
	assert.deepEqual([a.archive,a.caller,a.profile,a.route,a.receipt],[row.archive,row.caller,row.profile,row.route,row.receipt]);
	const fin=family==="dependent-fin",wit=row.profile==="wit-wasi",checks=fin?2036:family==="direct-proof-erasure"?1005:row.profile==="c"?22:21;
	assert.equal(sha256(test),fin?cert.test:cert.tests[wit?"wit":"native"]);
	const label=fin?"dependent-fin-ok":(family==="direct-proof-erasure"?"direct-proof":"optional-parameter")+"-"+row.profile;
	const stdout=sha256(label+":"+checks+"\n");
	assert.equal(stdout,(fin?row.deployments[0]:row.deployment).installed.stdout);assert.deepEqual(Object.keys(a.stages).sort(),["installed","moved","reoccupied"]);
	for(const stage of ["installed","moved","reoccupied"])
	{
		const clients=a.stages[stage],dir=stage==="installed"?"installed":"moved";assert.deepEqual(Object.keys(clients).sort(),wit?["pkg"]:["config","pkg"]);
		for(const [name,t] of Object.entries(clients))
		{
			assert.match(t.binary,/^[a-f0-9]{64}$/u);assert.equal(t.binary,a.stages.installed[name].binary);
			const providers=Object.fromEntries(Object.keys(row.providers).map(n=>[n,dir+"/lib/"+n]));
			assert.deepEqual(t,{binary: t.binary,checks,stdout,status: "passed",exit: 0,selected: row.providers,providers,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]});
		}
	}
	const negative=signatureNegative(family,row.profile,test),r=a.rejection;
	if(negative===null)assert.equal(r,null);
	else if(wit)assert.deepEqual(r,{source: sha256(negative),kind: "wasmtime",out: "direct-proof-wit-rejected:"+row.rejection.diagnostic});
	else
	{
		assert.deepEqual([r.source,r.kind,r.exit],[sha256(negative),"compiler",1]);assert.match(r.diagnostic,family==="optional-parameter"?/(no matching function|cannot convert|could not convert|invalid initialization)/iu:/(too many arguments|no matching function|requires 1 argument|candidate)/iu);
	}
}
