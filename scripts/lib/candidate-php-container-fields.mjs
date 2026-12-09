/** @file Track the PHP packet members a public call actually compares after a Lean round trip. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpAliasConsumer,phpAliasRequest} from "../../tests/helpers/php-alias-fixture.mjs";
import {phpVariantSignatures,phpVariantReviewedIr} from "../../tests/helpers/php-variant-fixture.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
export const phpContainerSuites={
	"php-aliases":["php","aliases","ALIAS","installed native PHP aliases preserve named contracts and target semantics on both source paths"],
	"php-variants":["php","variants","VARIANT","installed native PHP variants preserve named constructors for weak and strict callers"]
};
const variant=readFileSync(new URL("../../tests/fixtures/variant-consumers/php.php",import.meta.url),"utf8");
export function phpContainerRequest(suite,path){
	assert.ok(Object.hasOwn(phpContainerSuites,suite));return suite==="php-aliases"?phpAliasRequest(path):canonicalJson({signatures:phpVariantSignatures,types:phpVariantReviewedIr().types});
}
export function phpContainerClient(suite,mode,path){
	assert.ok(Object.hasOwn(phpContainerSuites,suite)&&["weak","strict"].includes(mode)&&["ordinary-source","reviewed-ir"].includes(path));
	return suite==="php-aliases"?phpAliasConsumer(mode,path):variant.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict"?1:0)+");").replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(path==="reviewed-ir"?"value":"arg")+"';");
}
export function phpContainerMembers(suite,ir,client){
	assert.ok(Object.hasOwn(phpContainerSuites,suite));const one=xs=>{assert.equal(xs.length,1);return xs[0];};
	if(suite==="php-aliases"){
		for(const s of ["$out = LeanAliases\\change_packet($packet);","same($out, new Packet($i + 1, $packet->text, $packet->rows, $packet->maybe, $packet->outcome));","$out !== $packet"])assert.ok(client.includes(s));
		return [containerMemberContract(ir,"aliases")];
	}
	const named=n=>({kind:"named",id:"lean:Variants."+n}),type=n=>one(ir.types.filter(t=>t.id===named(n).id));
	const d=one(ir.declarations.filter(d=>d.id===named("echo_nested").id)),packet=type("Packet"),nested=type("Nested"),signal=type("Signal");
	assert.deepEqual([d.parameters.map(p=>p.type),d.result.type],[[named("Nested")],named("Nested")]);
	assert.deepEqual([nested.kind,packet.kind,signal.kind],["variant","record","variant"]);
	assert.deepEqual(one(nested.cases.filter(c=>c.name==="packet")).fields.map(f=>[f.name,f.type]),[["value",named("Packet")]]);
	assert.deepEqual(signal.cases.map(c=>c.name),["idle","stopped","data","marker"]);
	const field=n=>one(packet.fields.filter(f=>f.name===n)).type;assert.deepEqual(field("current"),named("Signal"));assert.deepEqual(field("events"),{kind:"apply",constructor:"list",arguments:[named("Signal")]});
	for(const s of ["new Packet($signals[2], $events","$out = call('echo_nested', $input); same($out, $input);","$out->value->current !== $packet->current","$events[0] = new SignalStopped(); same($out->value->events, $signals);","new Packet(new SignalIdle(), [], null, [])"])assert.ok(client.includes(s),s);
	return [["variant","current"],["list","events"]].map(([shape,member])=>({shape,member,position:"field",record:packet.id,declaration:d.id}));
}
export function phpContainerFacts(suite,row,inner,ir){
	const e=row.php,alias=suite==="php-aliases",request=phpContainerRequest(suite,row.path),facts={},counts={};
	assert.deepEqual(e.executions.map(x=>x.mode),["weak","strict"]);assert.deepEqual(row.observation,e.executions[0].observation);
	assert.equal(e.requestSha256,sha256(request));assert.equal(e.deployment["request.json"].sha256,e.requestSha256);assert.equal(row.handoffRemovedBeforeExecution,true);
	for(const k of ["inMemoryProbeOnly","separateProcess","compilerFree","unchangedDeployment","publicConsumersRepeatedAfterProbe"])assert.equal(row.faults[k],true);
	assert.ok(row.faults.failures>(alias?100:200));assert.equal(alias?row.faults.partialInputCases:row.faults.partialInputs,64);
	for(const {mode,observation:o} of e.executions){
		const c=phpContainerClient(suite,mode,row.path),hash=sha256(c);assert.equal(e.consumerSources[mode],hash);assert.equal(e.deployment[mode+".php"].sha256,hash);
		assert.deepEqual([o.php,o.word_bits,o.primitives.length],[e.version,64,19]);assert.ok(o.api.endsWith("/php-native/relocated/vendor/"+inner.name+"/src/Api.php"));assert.ok(o.checks>(alias?5000:20000));
		if(alias)assert.equal(o.aliases,27);else{assert.deepEqual([o.families,o.constructors],[7,18]);assert.ok(o.calls>4000&&o.rejected>40);}
		const paths=Object.keys(inner.files).filter(k=>/^native\/linux-x64\/lib\w+\.so$/u.test(k)).sort();assert.equal(paths.length,4);assert.deepEqual(Object.keys(o.native_libraries).sort(),paths);
		for(const k of paths)assert.equal(o.native_libraries[k],inner.files[k].sha256);
		facts[mode]=phpContainerMembers(suite,ir,c);counts[mode]=o.checks;
	}
	assert.deepEqual(facts.strict,facts.weak);assert.notEqual(e.consumerSources.weak,e.consumerSources.strict);
	return {members:facts.weak,counts,sources:e.consumerSources,request:e.requestSha256,php:e.version,host:e.hostSha256,composer:e.composerVersion,tool:e.composerSha256,inner:e.packageReceiptSha256,faults:sha256(canonicalJson(row.faults))};
}
