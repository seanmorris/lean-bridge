/** @file Verify the stock CPAN resolver and the public caller before and after moving each installation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {ownedCheckedRecordHostedRoutes as routes} from "../../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {nativePerlCallerHash} from "./candidate-owned-native-perl-sites.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {perlAbis} from "./native-perl-candidate.mjs";

export const perlOwnerAppImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const module="LeanBridge::OwnedCheckedRecords",modes=["prebuilt-only","build-xs"],hash=x=>sha256(canonicalJson(x));
export const cpanResolverToolPins=["7d0e65169f38591e6c71b57a55c64dc98a60c72500f4faeec84988b7ffe2aec0  /usr/bin/cpanm"
	, "280e898bba947ae792834624ff719e91a22dcef6fde08c98a7e4a4f0f5c18c88  /usr/share/perl5/App/cpanminus/script.pm"];
const toolPins=cpanResolverToolPins,roles=["component","runtime"],digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const fullResult={borrowed_rejection_preserved: true,callback_calls: 2,callback_recovered: true,checks: 202,closure_reused: true,live_identities: 1,successful_transfer_consumed: true,transfer_rejection_preserved: true};
/**
 * Keep a resolver transcript once per route, only if every observation actually reproduced it.
 *
 * @param source - Original source or archive input.
 * @param runs - Completed application executions.
 */
export function packPerlOwnerInstall(source,runs)
{
	const resolution=runs[0].rows[0].resolution;
	const calls=runs.map(({rows,...base})=>({...base,rows: rows.map(({resolution: seen,...row})=>{
		assert.deepEqual(seen,resolution);return {...row,resolution: hash(seen)};
	})}));return {source,resolution,calls};
}
/**
 * Check every route/ABI/mode against its separately authenticated original hosted observation.
 *
 * @param receipt - Authenticated package receipt.
 * @param sites - Public call sites exercised by the client.
 * @param product - Immutable product revision under test.
 * @param pin - Required digest of the original evidence.
 */
export function checkPerlOwnerInstalls(receipt,sites,product,pin)
{
	assert.deepEqual([receipt.schemaVersion,receipt.product,receipt.pin],[1,product,pin]);
	assert.deepEqual(receipt.routes.map(x=>x.source.route),routes);assert.deepEqual(sites.rows.map(x=>x.route),routes);
	const hosts=new Map(),manifests=new Map(),runtimeImages=new Map();
	for(const [i,{source: s,resolution,calls}] of receipt.routes.entries())
	{
		const route=routes[i],site=sites.rows[i],client=site.clients.perl,full=route.endsWith("-full"),expected=full?fullResult:{checks: 9,result_only: true};
		assert.deepEqual([s.route,s.product,s.pin,s.receipt,s.caller,s.images],[route,product,pin,site.receipt,nativePerlCallerHash("perl",full),client.xs.images]);
		assert.equal(s.caller,client.caller);
		assert.deepEqual(s.packages.map(p=>p.role),roles);const [component,runtime]=s.packages;
		assert.deepEqual(component.requires,[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]);assert.deepEqual(runtime.requires,[]);
		assert.deepEqual([component.name,component.runtimeDelivery,runtime.name,runtime.runtimeDelivery,component.runtimeIdentity],
			["LeanBridge-OwnedCheckedRecords","dependency","LeanBridge-Runtime","provided",runtime.runtimeIdentity]);assert.equal(runtime.runtimeIdentity,site.runtime);digest(runtime.runtimeIdentity);
		for(const p of s.packages)
		{assert.deepEqual([p.target,p.ecosystem,p.profile,p.artifacts.length],["cpan","cpan","native-library-v1",1]);const [a]=p.artifacts;
			assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);digest(a.sha256);}
		assert.equal(component.artifacts[0].sha256,client.archive);checkCpanResolution(resolution,s.packages,module,toolPins);
		assert.deepEqual(Object.keys(s.observations).sort(),perlAbis.flatMap(a=>modes.map(m=>a+"/"+m)).sort());assert.deepEqual(calls.map(v=>v.configuration),perlAbis);
		for(const call of calls)
		{const {configuration: abi}=call,img=s.images[abi];
			assert.deepEqual([call.image,call.sourcePin,call.caller,call.route,call.rows.map(v=>v.mode)],[perlOwnerAppImage,hash(s),s.caller,route,modes]);
			for(const r of call.rows)
			{
				assert.equal(r.interpreter.configuration,abi);assertCheckedRecordPerlIdentity(abi,r.interpreter.identity);digest(r.interpreter.executableSha256);
				if(hosts.has(abi))assert.deepEqual(r.interpreter,hosts.get(abi));else hosts.set(abi,r.interpreter);
				assert.equal(r.resolution,hash(resolution));assert.deepEqual(Object.keys(r.traces).sort(),roles);digest(r.files);
				for(const [j,role] of roles.entries())
				{
					const t=r.traces[role],a=s.packages[j].artifacts[0];
					assert.deepEqual([t.archive,t.abi,t.operation],[a.sha256,img.abi,r.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only"]);
					for(const k of ["manifest","prebuilt","xs","trace"])digest(t[k]);
					if(manifests.has(t.archive))assert.equal(t.manifest,manifests.get(t.archive));else manifests.set(t.archive,t.manifest);
					if(role==="component")assert.equal(t.prebuilt,img.elf);
					else if(runtimeImages.has(abi))assert.deepEqual([t.archive,t.prebuilt],runtimeImages.get(abi));else runtimeImages.set(abi,[t.archive,t.prebuilt]);
					if(r.mode==="prebuilt-only")assert.equal(t.xs,t.prebuilt);
				}
				assert.deepEqual(Object.keys(r.installed.modules).sort(),["LeanBridge/OwnedCheckedRecords.pm","LeanBridge/Runtime.pm"]);
				for(const v of Object.values(r.installed.modules))digest(v);
				const k=abi+"/"+r.mode;assert.equal(client.matrix[k],expected.checks);assert.deepEqual(s.observations[k],expected);
				assert.deepEqual(r.installed.result,expected);assert.deepEqual(r.relocated,r.installed);
			}
		}
	}
}
