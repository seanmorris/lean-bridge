/** @file Check both scalar Subtype applications against a closed Maven classpath. */
import assert from "node:assert/strict";
import test from "node:test";
import {scalarObserved} from "../../scripts/lib/jvm-direct-subtype.mjs";
import {callbackJvmLibraries} from "../../scripts/lib/candidate-callback-maven-mirror.mjs";
import {directOutput} from "../../scripts/lib/candidate-direct-subtype.mjs";

test("a scalar Subtype needs both programs and a closed Maven classpath on each receiver",()=>{
	const archive="a".repeat(64),member="org/leanbridge/structuralsubtypes/1.0.0/structuralsubtypes-1.0.0.jar";
	const obs=(id,v,ch)=>({id,source: ch.repeat(64),original: v,relocated: v});
	const original=JSON.stringify({checks: 4119,rejections: 1042,snapshotControls: 6})+"\n";
	const sample={
		archive
		, checks: 4119
		, resolution: {pom: "b".repeat(64),resolved: {[member]: archive,...callbackJvmLibraries}}
		, observations: [obs("original",original,"c"),obs("boundary",directOutput,"d")]};
	for(const host of ["java","kotlin"])
{
		assert.equal(scalarObserved(host,sample).checks,4119);
		for(const edit of [
			v=>{delete v.resolution.resolved[member];}
			, v=>{v.observations.pop();}
			, v=>{v.observations[1].relocated=original;}

			, v=>{v.observations[1].source=v.observations[0].source;}
			, v=>{v.resolution.resolved["unreviewed.jar"]=archive;}]){
			const r=structuredClone(sample);edit(r);assert.throws(()=>scalarObserved(host,r));
			}
}
});
