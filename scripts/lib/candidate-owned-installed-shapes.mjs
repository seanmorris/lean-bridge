/** @file Match compiled record layouts to the values passed by the original installed callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,stat} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackSubtypeHostedDigest as hashFile} from "../../tests/helpers/callback-subtype-hosted-archive.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";
import {ownedClaimContract,ownedRecordSites,ownedModuleSource} from "./candidate-owned-record-model.mjs";
import {erasedClaim} from "./candidate-owned-php-wasm-proof.mjs";
import {readOwnedNugetSurfaces} from "./candidate-owned-nuget-surface.mjs";

const hostNames={wit: "wit-wasi",php: "php-native",dotnet: "dotnet"}, routes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
const callers={
	wit: ["078331d85c63142a5ef5bd465ee868b997a343e22609261d805c5963797f91f7","d63e0f4fc99b804abcdf53582f29bd66cbbc81a737d57896b370bc78d1b9340f"]
	, php: ["50f83314cded9a9c317802f4bb53d30a8b1bb636f8b36c88d5e1f0947fbcca4b","4f7d9e2170138cc2edcced6498174af61e1d1cc1942da8d37e4434d23b4a8bdb"]
	, dotnet: ["46a4d50dd459acb43fc77e2e573e1ed79d1e1aaa3fa79bccfd937ea51a459d89","499f93bc714b3d30fabc7b76feea7aaf357585328f7130babccf12222fd16f01"]
};
const once=xs=>{assert.equal(xs.length,1);return xs[0];};
/**
 * Adapt only public symbol names and the output label, as the original WIT fixture does.
 *
 * @param raw - Independently authored C fixture.
 * @param full - Whether this is the full export surface.
 */
export function installedWitCallerSource(raw,full)
{
	return raw.toString().replaceAll("owned_checked_records","owned_checked_records_wasmtime").replaceAll("OWNED_CHECKED_RECORDS","OWNED_CHECKED_RECORDS_WASMTIME")
		.replace("owned-checked-record-"+(full?"":"result-only-")+"c:","owned-checked-record-"+(full?"":"result-only-")+"wit-wasi:");
}
/**
 * Reconstruct the caller whose digest is recorded in the hosted installation.
 *
 * @param group - The selected WIT, PHP or .NET host.
 * @param full - Whether the package exposes the full author configuration.
 * @param read - Read original source at the candidate revision.
 */
export function installedOwnedCaller(group,full,read)
{
	assert.ok(Object.hasOwn(hostNames,group));
	const wit=group==="wit", suffix=group==="dotnet"?"dotnet.cs":"php.php",name=wit?(full?"installed.c":"result-only.c"):(full?"":"result-only-")+suffix;
	const raw=read("tests/fixtures/structured-types/owned-checked-record-"+name);
	assert.equal(sha256(raw),callers[group][full?0:1]);
	const text=raw.toString();
	const witnesses=wit
		?(full?[
			"mpz_cmp_ui(input->quota, 7)"
			, "out->holder = input->holder; out->quota = state->quota"
			, "mpz_cmp_ui(out.quota, 10)"
			, "mpz_set_ui(state.quota, 99)"
			, "mpz_cmp_ui(out.quota, 9)"
			, "expect_serial(session, out.holder, 41)"
			, "invalid_grants[i]"
			, "mpz_cmp_ui(grant_out.weight, 7)"
			, "memcmp(grant_saved, &grant_out"
			, "owned_checked_records_echo_claim(peer, &expired"]
			:["produced.value->holder","mpz_cmp_ui(observed, 20)","produced.has_value","release(&ticket_owner)"])
		:group==="dotnet"?(full?[
			"Check(incoming.Quota == N(7)"
			, "return Claim(incoming.Holder, 10)"
			, "Check(calls == 1 && callback.Quota == N(10)"
			, "(_ => Claim(ticket, 99))"
			, "invalid host reply recovers"
			, "SerialIs(echoed.Holder, 41"
			, "Api.EchoGrant(new Grant(ticket, N(0), N(8)))"
			, "Api.EchoGrant(new Grant(ticket, N(7), N(3)))"
			, "grant.Weight == N(7) && grant.Limit == N(8)"
			, "both grant rejections preserve owner"]
			:["Api.NewTicket(new BigInteger(20)","produced.Value.Quota == BigInteger.Zero","Api.Serial(produced.Value.Holder) == new BigInteger(20)"])
			:(full?[
				"$incoming->quota->isEqualTo(7)"
				, "return claim($incoming->holder, 10)"
				, "with_recovery($reply, $valid)"
				, "$output->quota->isEqualTo(10)"
				, "fn(Claim $incoming) => claim($ticket, 99)"
				, "post-transfer failure recovers"
				, "serial_is($echoed->holder, 41"
				, "echo_grant(new Grant($ticket, Big::of(0), Big::of(8)))"
				, "echo_grant(new Grant($ticket, Big::of(7), Big::of(3)))"
				, "both grant rejections preserve owner"]
				:["$claim = claim_for($ticket)","$claim->value->quota->isEqualTo(0)","serial($claim->value->holder)->isEqualTo(17)"]);
	for(const term of witnesses)assert.ok(text.includes(term),term);
	const installed=wit?installedWitCallerSource(raw,full):text;
	return {source: sha256(raw),installed: sha256(installed)};
}

/**
 * Check the installed C layout and WIT exports, including the absence of erased fields.
 *
 * @param header - Wasmtime C adapter header bytes.
 * @param wit - World interface bytes from the installed package.
 * @param full - Whether the package exposes callback and echo functions.
 */
export function witClaimApi(header,wit,full)
{
	const block=once([...header.toString().matchAll(/^struct owned_checked_records_wasmtime_claim_t \{\n([\s\S]*?)^\};$/gmu)]);
	assert.deepEqual(block[1].trim().split("\n").map(s=>s.trim()),["owned_checked_records_wasmtime_ticket_t holder;","mpz_srcptr quota;"]);
	for(const s of ["resource identity-ticket","claim-for: func","serial: func","new-ticket: func"]) assert.ok(wit.includes(s),s);
	for(const s of ["with-claim-callback: func","echo-claim: func","echo-grant: func"]) assert.equal(wit.includes(s),full,s);
	return {layout: sha256(block[0]),interface: sha256(wit)};
}

/**
 * Call only after verifying the full hosted replay(s) and their canonical reports.
 *
 * @param group - The selected WIT, PHP or .NET host.
 * @param candidate - Immutable commit identifying the package sources.
 * @param root - Extracted original hosted evidence directory.
 * @param inputs - Verified reports paired with their original canonical bytes.
 * @param read - Read original source at the candidate revision.
 */
export async function ownedInstalledShapes(group,candidate,root,inputs,read)
{
	assert.ok(Object.hasOwn(hostNames,group));const wit=group==="wit",host=hostNames[group],lean=read("tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean");
	assert.equal(sha256(lean),ownedModuleSource);assert.equal(inputs.length,wit?1:2);
	const reports=inputs.map(({raw,observed})=>{
		const r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),observed.reportSha256);
		assert.deepEqual([r.group,observed.lane,observed.producerCommit,r.reports.map(v=>v.route),observed.routes.map(v=>v.route)],[group,group,candidate,routes,routes]);
		return r;
	});
	const rows=[],archives=[],dotnet=group==="dotnet";
	for(const [i,route] of routes.entries())
	{
		const full=route.endsWith("-full"),counts=full?{wit: 928,php: 180,dotnet: 190}[group]:(wit?14:4);
		const caller=installedOwnedCaller(group,full,read),dir=join(root,"evidence",group,route,"handoff");
		const raw=await readFile(join(dir,"package-set-receipt.json")),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));const receipt=sha256(raw);
		const pkg=once(r.packages),archive=once(pkg.artifacts),slug="owned-checked-records"+(full?"":"-result-only");
		const nuget="LeanBridge.OwnedCheckedRecords"+(full?"":".ResultOnly");
		assert.deepEqual([pkg.target,pkg.name,pkg.role,pkg.version],[dotnet?"nuget":host,dotnet?nuget:wit?slug:"leanbridge/"+slug,"component","1.0.0"]);
		const path=dotnet?nuget+".1.0.0.nupkg":wit?slug+"-1.0.0-wit-wasi.tar.gz":"leanbridge-"+slug+"-1.0.0-linux-x86_64.zip";
		assert.equal(archive.path,"archives/"+path);const file=join(dir,archive.path);
		assert.equal((await stat(file)).size,archive.bytes);assert.equal(await hashFile(file),archive.sha256);
		for(const [j,report] of reports.entries())
		{
			const entry=report.reports[i],row=inputs[j].observed.routes[i];
			assert.deepEqual([entry.packageSetReceiptSha256,row.receiptSha256,entry.observations[host],row.checks[host]],
				[receipt,receipt,{checks: counts,consumerSha256: caller.installed},counts]);
			assert.deepEqual(entry.repeated[host],{checks: counts,stdout: "owned-checked-record-"+(full?"":"result-only-")+host+":"+counts+"\n"});
			for(const flag of ["sourceFreeInstallation","handoffRemovedBeforeRelocatedExecution","relocatedInstallation","immutableInstalledInputs","deterministicReassembly"])assert.equal(entry[flag],true,flag);
			assert.deepEqual(entry.reassembled.packages.map(v=>[v.archive,v.sha256]),[[path,archive.sha256]]);
		}
		// Read selected members to stdout. Do not unpack compilers or several hundred MiB of libraries to disk or into JS memory.
		const member=p=>execFileSync(wit?"tar":"unzip",wit?["-xzOf",file,slug+"-1.0.0-wit-wasi/"+p]:["-p",file,p],{maxBuffer: 12<<20});
		const prefix=wit?"share/lean-bridge/component/":"lean-bridge/component/",modelRaw=member(prefix+"model.json"),model=JSON.parse(modelRaw);
		assert.deepEqual(JSON.parse(member(prefix+"binding-ir.json")),model.bindingIr);assert.equal(exchangeBindingHash(model.bindingIr),model.bindingIrSha256);
		assert.equal(model.sourceIdentity.sourceTreeSha256,r.source.treeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),route.startsWith("reviewed-"));
		const sites=ownedRecordSites(model,full),contract=ownedClaimContract(model,lean,full,"native");
		let api;
		if(wit) api=witClaimApi(member("include/owned_checked_records_wasmtime.h"),member("wit/"+slug+".wit"),full);
		else if(dotnet)
		{
			archives.push(file);
			api={interface: sha256(member("lib/net8.0/LeanBridge.OwnedCheckedRecords.dll"))};
		}
		else
		{
			const php=member("src/Api.php");assert.deepEqual(JSON.parse(member("composer.json")).autoload.files,["src/Api.php"]);
			const {phpClass,...rest}=erasedClaim(model,php,lean,full,"native");assert.deepEqual(rest,contract);api={layout: phpClass,interface: sha256(php)};
		}
		rows.push({
			route
			, receipt
			, archive: archive.sha256
			, archiveBytes: archive.bytes
			, runtime: pkg.runtimeIdentity
			, tree: r.source.treeSha256
			, model: sha256(modelRaw)
			, binding: model.bindingIrSha256
			, source: ownedModuleSource
			, caller
			, checks: counts
			, sites
			, contract
			, api});
	}
	if(dotnet)
	{
		const surfaces=await readOwnedNugetSurfaces(archives);
		for(const [i,surface] of surfaces.entries())
		{
			assert.equal(rows[i].api.interface,surface.assembly);
			rows[i].api.layout=sha256(canonicalJson(surface.claim));rows[i].api.surface=surface;
		}
	}
	assert.equal(new Set(rows.map(v=>v.tree)).size,4);assert.equal(new Set(rows.map(v=>v.receipt)).size,4);
	assert.equal(new Set(rows.map(v=>v.runtime)).size,1);
	return {schemaVersion: 1,scope: "owned-installed-sites",group,candidate,reports: inputs.map(v=>v.observed.reportSha256),rows};
}
