/** @file Identify the installed Java and Kotlin callers of aliased, variant and list packet members. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {mavenFeedRecordSha} from "./candidate-jvm-maven-prerequisites.mjs";
import {jvmAliasConsumer,jvmAliasPublicChecks} from "../../tests/helpers/jvm-alias-fixture.mjs";
import {jvmVariantConsumer,jvmVariantPublicChecks} from "../../tests/helpers/jvm-variant-fixture.mjs";
import {jvmKotlinMetadataConsumer} from "../../tests/helpers/jvm-kotlin-metadata-fixture.mjs";
import {containerMemberContract} from "./candidate-native-container-fields.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";

// The original Kotlin variant consumer compares packets on the Java projection.
// Also exercise the distinct Kotlin projection in that same clean installed process.
const qualified="org.leanbridge.variants.kotlin.";
const kotlinPacket=`
private fun checkInstalledKotlinPacket() {
    val events = arrayOf<K.Signal>(K.SignalIdle(), K.SignalData(42L, "event"))
    val packet = K.Packet(K.SignalData(7L, "current"), events, K.Option.none(), emptyArray<K.Mode>())
    val copied = (K.Api.echoNested(K.NestedPacket(packet)) as K.NestedPacket).value
    val current = copied.current as K.SignalData
    check(current.count == 7L && current.label == "current")
    events[0] = K.SignalStopped()
    check(copied.events !== events && copied.events.size == 2 && copied.events[0] is K.SignalIdle)
    val second = copied.events[1] as K.SignalData
    check(second.count == 42L && second.label == "event")
    val empty = K.Packet(K.SignalIdle(), emptyArray<K.Signal>(), K.Option.none(), emptyArray<K.Mode>())
    val back = (K.Api.echoNested(K.NestedPacket(empty)) as K.NestedPacket).value
    check(back.current is K.SignalIdle && back.events.isEmpty())
    Wire.result("variants/kotlin-packet-fields", Wire.integer(2), true)
}
`.replaceAll("K.",qualified);

/**
 * Extend the JVM Packet client with the required field checks.
 *
 * @param fixture - Lean project under test.
 * @param host - Downstream runtime or language.
 * @param source - Source of the downstream client.
 */
export function extendPacketClient(fixture,host,source)
{
	assert.ok(["aliases","variants"].includes(fixture)&&["java","kotlin"].includes(host));
	if(fixture!=="variants"||host!=="kotlin")return source;
	assert.equal(source.split("fun main() {").length,2);
	return source.replace("fun main() {","fun main() {\n    checkInstalledKotlinPacket()")+kotlinPacket;
}

/**
 * Collect Packet client programs for one JVM language.
 *
 * @param fixture - Lean project under test.
 * @param host - Downstream runtime or language.
 */
export function packetPrograms(fixture,host)
{
	const alias=fixture==="aliases",initial=(alias?jvmAliasConsumer:jvmVariantConsumer)(host);
	const source=extendPacketClient(fixture,host,initial);
	const metadata=host==="kotlin"?jvmKotlinMetadataConsumer(fixture):null;
	return {source: metadata?source.replace("fun main() {","fun main() {\n    checkKotlinMetadata()"):source
		, metadata
		, signatures: (alias?jvmAliasPublicChecks:jvmVariantPublicChecks)(host)};
}

/**
 * Match generated Packet members to their binding metadata.
 *
 * @param fixture - Lean project under test.
 * @param host - Downstream runtime or language.
 * @param ir - Public binding IR for this author route.
 * @param options - Generated source and compiled member metadata.
 * @param options.source - Source of the downstream client.
 * @param options.metadata - Recorded package resolution metadata.
 */
export function jvmPacketMembers(fixture,host,ir,{source,metadata})
{
	const java=host==="java";assert.ok(java||host==="kotlin");
	const requireTerms=(s,terms)=>{for(const t of terms)assert.ok(s.includes(t),"Missing "+host+" field check: "+t);};
	if(fixture==="aliases")
	{
		requireTerms(source,[
			java?"new Packet(41,":"Packet(41,"
			, "Api.changePacket(packet)"
			, java?"equal(changed, new Packet(42,":"equal(changed, Packet(42,"
			, java?"equal(field.getAccessor().invoke(a), field.getAccessor().invoke(b))":"equal(field.accessor.invoke(a), field.accessor.invoke(b))"]);
		if(!java)requireTerms(metadata,["import org.leanbridge.aliases.kotlin.Api","val copied = Api.changePacket(packet)","metadataVerify(copied.count == 42L)"]);
		return [containerMemberContract(ir,"aliases")];
	}
	assert.equal(fixture,"variants");
	requireTerms(source,[
		"Packet(cases[2], events"
		, "Api.echoNested(nested)"
		, "equal(copied, nested)"
		, "copied.value().events()[0]"
		, java?"equal(field.getAccessor().invoke(actual), field.getAccessor().invoke(expected))":"equal(field.accessor.invoke(actual), field.accessor.invoke(expected))"]);
	if(!java)requireTerms(source,["fun main() {\n    checkKotlinMetadata()\n    checkInstalledKotlinPacket()",qualified+"Api.echoNested(", "current.count == 7L","copied.events[0] is "+qualified+"SignalIdle","back.events.isEmpty()"]);
	return variantPacketFields(ir);
}

/**
 * Collect JVM container observations for the recorded trial.
 *
 * @param fixture - Lean project under test.
 * @param row - Recorded observations for one author route.
 * @param ir - Public binding IR for this author route.
 */
export function jvmContainerObservations(fixture,row,ir)
{
	const {profile,jvm,faults: f}=row,p=packetPrograms(fixture,profile),obs=row.observation;
	assert.equal(sha256(canonicalJson(jvm.dependencies)),mavenFeedRecordSha,"Installed process must use the authenticated third-party prerequisites");
	const matched=(o,id)=>Number(o.results.find(x=>x.id===id&&x.status==="matched")?.observed.integer);
	assert.equal(jvm.consumerSourceSha256,sha256(p.source));assert.equal(jvm.signaturesSha256,sha256(p.signatures));
	assert.ok(f.isolatedInstrumentedProjection===true&&f.releaseJarUnchanged===true&&f.normalExitCleanup===true);
	assert.equal(f.partialInputChecks,64);
	const launches=jvm.runtimeExecutions;assert.equal(launches.length,2);
	assert.deepEqual(launches[0].observation,launches[1].observation);
	for(const launch of launches)
	{
		assert.deepEqual([launch.code,launch.stderr],[0,""]);assert.deepEqual(JSON.parse(launch.stdout),launch.observation);
		assert.deepEqual(launch.observation.results,obs.results.filter(x=>x.status!=="rejected-at-compile-time"));
		assert.equal(launch.observation.apiLocation,obs.apiLocation);
		assert.equal(matched(launch.observation,fixture+"/assertions"),row.checks);
	}
	if(profile==="kotlin")
	{
		assert.equal(jvm.kotlinMetadataSourceSha256,sha256(p.metadata));assert.ok(jvm.kotlinMetadataChecks>10);
		assert.equal(matched(obs,"kotlin-metadata/assertions"),jvm.kotlinMetadataChecks);
	}
	if(fixture==="variants")
	{
		assert.equal(jvm.handoffRemovedBeforeExecution,true);assert.ok(f.checks>100);
		assert.ok(row.calls>4000&&row.rejected===33&&row.nativeFaults.realLeanExecution===true);
		assert.equal(matched(obs,"variants/calls"),row.calls);assert.equal(matched(obs,"variants/rejections"),row.rejected);
		if(profile==="kotlin")assert.equal(matched(obs,"variants/kotlin-packet-fields"),2);
	}else
	{
		assert.ok(f.checks>150&&row.catalog.originalAliasChains===true&&row.catalog.transparentTargetTypes===true);
	}
	return jvmPacketMembers(fixture,profile,ir,p);
}
