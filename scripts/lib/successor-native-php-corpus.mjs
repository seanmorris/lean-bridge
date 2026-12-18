/** @file Scope the combined native Composer run and recover positions from the actual PHP programs. */
import assert from "node:assert/strict";
import {installedSuiteLanes} from "./candidate-installed-origin.mjs";
import {componentRecordFields} from "./candidate-component-record-fields.mjs";
import {phpContainerMembers} from "./candidate-php-container-fields.mjs";
import {phpPositionFacts} from "./candidate-php-positions.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const slugs=["callables","compounds","structured-callables","collections","aliases","variants"];
/**
 * Select one exact suite of the single complete six-upload job.
 *
 * @param suite - Original PHP suite name.
 * @param run - Hosted run ID.
 * @param job - First attempt's job ID.
 * @param repair - Select the separately built fixed Composer product.
 */
export function nativePhpCorpusLane(suite,run,job,repair=false)
{
	const expectedUploads=slugs.map(s=>"php-"+s);assert.ok(expectedUploads.includes(suite));
	assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	if(repair)assert.deepEqual([run,job],[48976964458,150640560559]);
	return {...installedSuiteLanes.php
		, run
		, job
		, only: suite
		, expectedUploads
		, requireSuccess: true
		, artifactProduct: repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae"
		, verifier: repair?"2e2f7c215824325c8c69f4a5be1721310a115043":"415c8e8287354bc43c9a299bf02ce8621393c43d"
		, tag: repair?"repaired-php-native-corpus":"unified-php-native-corpus"
		, title: repair?"Install repaired native Composer packages":"Installed successor native PHP corpus"
		, execution: repair?"Build and execute the six repaired PHP suites twice":"Build and execute the six successor PHP suites twice"
		, scope: repair?"repaired-installed-composer-corpus":"successor-installed-composer-corpus"};
}

/**
 * Require the candidate public client to compare a concrete value in each named direction.
 *
 * @param suite - Exact original suite.
 * @param ir - Binding IR recovered from the installed package.
 * @param src - Complete program used for this lexical mode and author route.
 * @param row - Release identity and observations independently checked from this archive.
 */
export function nativePhpCorpusPositions(suite,ir,src,row)
{
	const route=row.path,claims=new Set();assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	const add=(shape,position)=>claims.add(["php-native",shape,route,position].join("/"));
	if(suite==="php-collections")
	{
		const fields=componentRecordFields(suite,ir,src);assert.deepEqual(fields,row.facts.fields);
		for(const f of fields)add(f,"field");
		// componentRecordFields checks the exact parameter/result types of recordInspect and recordShuffle.
		add("bool","result");add("record","parameter");add("record","result");
		const reverse=ir.declarations.filter(d=>d.id==="lean:Collections.arrayReverseUInt32");
		assert.equal(reverse.length,1);const list=t=>({kind: "apply",constructor: "array",arguments: [t]}),u32=list(list({kind: "primitive",name: "uint32"}));
		assert.deepEqual(reverse[0].parameters.map(p=>p.type),[u32]);assert.deepEqual(reverse[0].result.type,u32);
		for(const term of ["'uint32' =>","foreach ($cases as $kind => $values)","$reverse = 'array_reverse_' . $kind;","same(callPublic($reverse, []), []);","array_map($normalize, array_reverse($row))","rejected(TypeError::class, fn() => callPublic($reverse, null))"])assert.ok(src.includes(term),term);
		add("array","parameter");add("array","result");
	}
	else if(suite==="php-aliases"||suite==="php-variants")
	{
		const fields=phpContainerMembers(suite,ir,src);assert.deepEqual(fields,row.facts.members);
		for(const f of fields)add(f.shape,"field");
	}
	else
	{
		assert.ok(["php-callables","php-compounds","php-structured-callables"].includes(suite));
		const positions=phpPositionFacts(suite,ir,src);
		for(const {shape,positions: ps} of positions.scope)for(const p of ps)add(shape,p);
		for(const [shape,v] of Object.entries(positions.identity??{}))add(shape,v.position);
		for(const f of positions.fields?.fields??[])add(f.shape,"field");
	}
	return [...claims].sort();
}
