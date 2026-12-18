/** @file Select the labeled CPAN callback example, never an adjacent usage fragment. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * Keep the candidate's own example validator, filename and expected stdout, passing only the
 * explicitly labeled example in its original section. Require unchanged executable bytes.
 *
 * @param guide - Complete candidate Perl guide.
 * @param original - Candidate's unmodified example validator.
 */
export function namedPerlStructuredExample(guide,original)
{
	const heading="### Structured callback values\n",sections=guide.split(heading);assert.equal(sections.length,2);
	const lines=sections[1].split(/^#{1,3} /mu)[0].split("\n");
	const label="save `structured-example.pl`:",indices=lines.flatMap((s,i)=>s===label?[i]:[]);assert.equal(indices.length,1,"Missing or ambiguous structured-example.pl");
	let i=indices[0]+1;while(i<lines.length && lines[i]==="") i++;
	assert.equal(lines[i],"```perl");const end=lines.indexOf("```",i+1);assert.ok(end>i+1);
	const selected=lines.slice(i,end+1).join("\n")+"\n";
	const result=original(heading+selected);
	assert.equal(result.filename,"structured-example.pl");assert.equal(result.stdout,"copied\n2\n");
	assert.equal(result.sourceSha256,sha256(result.source));assert.equal(result.sourceSha256,"c5dceab907ca3050f987b0f37e2de64079625e022dab8380e9319498be52c532");
	return result;
}
