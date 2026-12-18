/** @file Check Perl Packet fields against their installed declarations. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "./helpers/native-alias-fixture.mjs";
import {cVariantReviewedIr} from "./helpers/c-variant-fixture.mjs";
import {compoundReviewedIr} from "./helpers/compound-source-fixture.mjs";
import {primitiveFields} from "./helpers/record-fixture.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {perlPacketObservation,perlPacketSites,perlPacketSpec} from "../scripts/lib/candidate-perl-packet-fields.mjs";
import {perlPacketClient} from "../scripts/lib/candidate-perl-packet-clients.mjs";
import {packetFieldSites} from "../scripts/lib/candidate-perl-packet-receipt.mjs";
const data={
	compounds: {ir: compoundReviewedIr,fields: ["result/nested","tuple/products"]}
	, aliases: {ir: nativeAliasReviewedIr,fields: ["alias/count"]}
	, variants: {ir: cVariantReviewedIr,fields: ["variant/current","list/events"]}
};
for(const [suite,{ir,fields}] of Object.entries(data))
{
	test(suite+" only contributes directly observed field positions",()=>{
		const sites=perlPacketSites(suite,ir());assert.deepEqual(packetFieldSites(suite,sites),fields.map(k=>k.split("/")[0]));
		for(const bad of [sites.slice(1),[...sites,sites[0]],sites.map(v=>({...v,position: "result"})),sites.map(v=>({...v,record: "lean:Other.Packet"}))])
{
			assert.throws(()=>packetFieldSites(suite,bad));
}
	});
	const s=perlPacketSpec(suite),module="LeanBridge::"+s.module,digest=h=>h.repeat(64),inputs={client: {perl: Buffer.from("full")},bounds: {perl: Buffer.from("edge")}};
	test(suite+": field claims stop at the actual immediate packet members",()=>{
		const sites=perlPacketSites(suite,ir());assert.deepEqual(sites.map(x=>x.shape+"/"+x.member),fields);
		checkPerlEvidenceModule(module);
		for(const site of sites)
{const bad=ir();bad.types.find(t=>t.id===site.record).fields.find(f=>f.name===site.member).type={kind: "primitive",name: "unit"};assert.throws(()=>perlPacketSites(suite,bad));}
		assert.throws(()=>checkPerlEvidenceModule(module+"Extra"));
	});
	test(suite+": all Perl builds and XS modes must show the installed modules, library and recovered result",()=>{
		const installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>{
			const [version,threads]=configuration.split("-"),a="arch/";const names=[
				"auto/LeanBridge/"+s.module+"/"+s.module+".so"
				, "auto/LeanBridge/Runtime/Runtime.so"

				, "LeanBridge/Runtime/native/liblean_bridge_native.so"
				, "LeanBridge/Runtime/native/libleanshared.so"
				, "LeanBridge/"+s.module+"/native/libcomponent_0123456789abcdef0123.so"];
			const result={
				checks: s.checks
				, word_bits: 64
				, perl: "v"+version
				, threaded: threads==="threaded"
				, api: a+"LeanBridge/"+s.module+".pm"
				, native_libraries: Object.fromEntries(names.map((p,i)=>[a+p,digest(String(i))]))
				, primitives: Object.values(primitiveFields).map(name=>suite==="variants"?name:{name,checks: 8,rejected_cases: 1}),...suite==="variants"?{calls: 4226,rejected: 116}:{}};
			const trace=h=>({archive: digest(h),operation: mode==="build-xs"?"generated-xs-only":"prebuilt-xs"}),cold={result,output: s.output};
			return {configuration,mode,cold,relocated: structuredClone(cold),traces: {component: trace("7"),runtime: trace("8")},caller: sha256(inputs.client.perl),probe: sha256(inputs.bounds.perl)};
		}));
		const c={component: digest("7"),runtime: digest("8"),installs};assert.equal(perlPacketClient(suite,c,inputs).observations.length,8);
		for(const edit of [
			x=>x.installs.pop()
			, x=>x.installs.reverse()
			, x=>{x.installs[1].traces.runtime.operation="prebuilt-xs";}
			, x=>{x.installs[2].cold.result.threaded=!x.installs[2].cold.result.threaded;x.installs[2].relocated=structuredClone(x.installs[2].cold);}
			, x=>{x.installs[3].relocated.output="";}
			, x=>{x.installs[4].probe=digest("4");}]){
			const bad=structuredClone(c);edit(bad);assert.throws(()=>perlPacketClient(suite,bad,inputs));
			}
		const {result,output}=installs[0].cold,broken=structuredClone(result);delete broken.native_libraries["arch/LeanBridge/Runtime/native/libleanshared.so"];
		assert.throws(()=>perlPacketObservation(suite,perlProofConfigs[0],"build-xs",broken,output));
		assert.throws(()=>perlPacketObservation(suite,perlProofConfigs[0],"prebuilt-only",result,output.replace("42","41")));
	});
}
