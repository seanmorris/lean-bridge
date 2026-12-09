/** @file Do not substitute another language's layout, a proof-bearing record, or an incorrectly typed callback. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {generateOwnedCppPackage} from "../../src/backends/cpp/owned-package.mjs";
import {generateOwnedPerlXs} from "../../src/backends/perl/owned-xs.mjs";
import {ownedCheckedRecordNativeSelection} from "./owned-checked-record-native-fixture.mjs";
import {checkOwnedNativeC,checkOwnedNativeCpp,checkOwnedPerlRecords} from "../../scripts/lib/candidate-owned-native-perl-api.mjs";
import {compareNativePerlRoute,nativePerlBuildPair} from "../../scripts/lib/candidate-native-perl-build-pair.mjs";
import {perlAbis} from "../../scripts/lib/native-perl-candidate.mjs";
import {addNativePerlPairCells,nativePerlNewPositions} from "../../scripts/lib/candidate-native-perl-pair-cells.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";

const options={transferredInputs: true,anchoredResults: true,hostCallbacks: true};
const receipt=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
test("only independent, complete installed native and Perl pairs enter the candidate ledger",()=>{
	const {candidate,ownedNativePerlPairs: pairs}=JSON.parse(receipt("ledger")),ledger={candidate,ownedNativePerlPairs: pairs};
	const exact=new Map();
	assert.equal(addNativePerlPairCells(exact,ledger,receipt),52);
	assert.deepEqual([...exact.keys()].sort(),["native","perl"].flatMap(nativePerlNewPositions).sort());
	for(const profile of ["native","perl"])
	{
		const lane="owned-"+profile+"-pair",second=lane+"-second-sites";
		const first={acceptance: JSON.parse(receipt(lane+"-first")),replay: JSON.parse(receipt(lane+"-first-sites"))};
		assert.throws(()=>nativePerlBuildPair(profile,candidate,[first,first]),/Not two independent builds/u);
		const reject=(change,editPins)=>{
			const pins=structuredClone(ledger),entry=pins.ownedNativePerlPairs[profile];
			const sites=JSON.parse(receipt(second));if(change)change(sites);
			const raw=Buffer.from(canonicalJson(sites));entry.builds[1].sites=sha256(raw);
			if(editPins)editPins(entry);
			const result=new Map();
			assert.throws(()=>addNativePerlPairCells(result,pins,k=>k===second?raw:receipt(k)),{code: "ERR_ASSERTION"});
			assert.equal(result.size,0,"Do not partially credit a mixed pair");
		};
		reject(null,p=>{p.builds[1]=p.builds[0];});
		reject(null,p=>{p.builds[0].job=p.builds[1].job;});
		reject(r=>{r.sites.rows[0].contract.fields.push("bounded");});
		reject(r=>{r.sites.rows[1].contract.callback=r.sites.rows[0].contract.callback;});
		reject(r=>{r.build.routes[0].archives[0].sha256="0".repeat(64);});
		if(profile==="perl")
		{
			reject(r=>{delete r.sites.rows[0].clients.perl.xs.images[perlAbis[0]];});
			reject(r=>{delete r.sites.rows[2].clients.perl.matrix[perlAbis[1]+"/build-xs"];});
		}
		else reject(r=>{r.sites.rows[0].clients.c.caller=r.sites.rows[0].clients.cpp.caller;});
	}
});
test("no single build, foreign candidate, or nested resource can qualify a release position",()=>{
	const native=nativePerlNewPositions("native"),perl=nativePerlNewPositions("perl");
	assert.deepEqual([new Set(native).size,new Set(perl).size],[28,24]);
	assert.ok([...native,...perl].every(k=>!k.includes("/proof/")||!k.endsWith("/result")));
	assert.ok([...native,...perl].every(k=>!k.includes("/resource/")||!k.includes("callback")));
	assert.ok(perl.includes("perl/checked-record/reviewed-ir/field"));
	const exact=new Map(),ledger={candidate: corpusCandidate,ownedNativePerlPairs: {perl: {voComment: 1,builds: [{}]}}};
	const unread=()=>{throw new Error("unexpected read");};
	assert.equal(addNativePerlPairCells(exact,{candidate: corpusCandidate},unread),0);
	assert.throws(()=>addNativePerlPairCells(exact,ledger,unread),{code: "ERR_ASSERTION"});
	assert.throws(()=>addNativePerlPairCells(exact,{...ledger,candidate: "0".repeat(40)},unread),{code: "ERR_ASSERTION"});
	assert.equal(exact.size,0);
});
const changed=(raw,from,to)=>{
	const s=raw.toString();assert.ok(s.includes(from),"test did not match "+from);
	return Buffer.from(s.replace(from,to));
};
test("only the local XS link may vary; retain both hashes without weakening prebuilt or public API identity",()=>{
	const original="1".repeat(64),rebuilt="2".repeat(64),abi="3".repeat(64);
	const images=Object.fromEntries(perlAbis.map(id=>[id,{abi,path: "prebuilt/"+abi+"/OwnedCheckedRecords.so",elf: original,fallback: original}]));
	const a={route: "ordinary-full",clients: {perl: {xs: {images},module: original}}},b=structuredClone(a);
	b.clients.perl.xs.images[perlAbis[0]].fallback=rebuilt;
	const r=compareNativePerlRoute("perl",a,b);
	assert.deepEqual(r.fallback.map(obs=>obs[perlAbis[0]]),[original,rebuilt]);
	assert.equal(a.clients.perl.xs.images[perlAbis[0]].fallback,original);
	for(const mutate of [
		r=>{delete r.clients.perl.xs.images[perlAbis[0]];}
		, r=>{delete r.clients.perl.xs.images[perlAbis[0]].fallback;}
		, r=>{r.clients.perl.xs.images[perlAbis[0]].elf=rebuilt;}
		, r=>{r.clients.perl.xs.images[perlAbis[0]].path="different.so";}
		, r=>{r.clients.perl.module=rebuilt;}
	]){
		const bad=structuredClone(b);mutate(bad);assert.throws(()=>compareNativePerlRoute("perl",a,bad));
	}
	// C and C++ have no XS exception, including for properties accidentally named 'fallback'.
	assert.throws(()=>compareNativePerlRoute("native",a,b));
});
test("native record layout and both callback types come from the public C and C++ headers",()=>{
	for(const full of [true,false])
	{
		const route=full?"reviewed-full":"reviewed-result-only",selection=ownedCheckedRecordNativeSelection(route,["c","cpp"]);
		const gen=generateOwnedCppPackage(selection.reviewedIr,full?options:{}),c=Buffer.from(gen.c.header);
		const header=s=>Buffer.from(gen.files["include/owned_checked_records"+s+".hpp"]);
		const cpp={api: header(""),values: header("-values"),conversions: header("-conversions")};
		assert.equal(checkOwnedNativeC(c,full).claim.length,2);checkOwnedNativeCpp(cpp,full);
		assert.throws(()=>checkOwnedNativeC(changed(c,"mpz_srcptr quota;","mpz_srcptr quota; bool bounded;"),full));
		assert.throws(()=>checkOwnedNativeCpp({...cpp,values: changed(cpp.values,"Nat quota{};","Nat quota{}; bool bounded{};")},full));
		assert.throws(()=>checkOwnedNativeCpp({...cpp,api: changed(cpp.api,"inline Nat serial(const Ticket& a0)","inline Nat serial(const Claim& a0)")},full));
		if(!full) continue;
		assert.throws(()=>checkOwnedNativeC(changed(c,"owned_checked_records_with_claim_callback(","owned_checked_records_fake("),true));
		const ret="-> std::same_as<Claim>;",label="template<class F> concept OwnedCallback3 = ";
		const [before,after]=cpp.api.toString().split(label);
		const altered=Buffer.concat([Buffer.from(before+label),changed(after,ret,"-> std::same_as<Nat>;")]);
		assert.throws(()=>checkOwnedNativeCpp({...cpp,api: altered},true));
		assert.throws(()=>checkOwnedNativeC(c,false));assert.throws(()=>checkOwnedNativeCpp(cpp,false));
	}
});
test("the CPAN class must check and expose exactly the proof-free constructor fields",()=>{
	for(const full of [true,false])
	{
		const selection=ownedCheckedRecordNativeSelection(full?"reviewed-full":"reviewed-result-only",["cpan"]);
		const gen=generateOwnedPerlXs(selection.reviewedIr,"LeanBridge::OwnedCheckedRecords",full?options:{});
		const pm=Buffer.from(gen.valuesSource);
		assert.deepEqual(checkOwnedPerlRecords(pm,full).claim,["holder","quota"]);
		assert.throws(()=>checkOwnedPerlRecords(changed(pm,"qw(holder quota)","qw(holder quota bounded)"),full));
		assert.throws(()=>checkOwnedPerlRecords(changed(pm,"sub quota { $_[0]->{quota} }","sub quota { $_[0]->{holder} }"),full));
		assert.throws(()=>checkOwnedPerlRecords(changed(pm,"package LeanBridge::OwnedCheckedRecords::Claim;","package Other::Claim;"),full));
		if(full) assert.throws(()=>checkOwnedPerlRecords(pm,false));
	}
});
