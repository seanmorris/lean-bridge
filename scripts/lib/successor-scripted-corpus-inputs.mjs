/** @file Select actual product sources for installed Python or Ruby corpus observations. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";

/**
 * Read public callers, typed/fault probes and the executed documentation block from one revision.
 *
 * @param profile - Host whose real examples are being checked.
 * @param file - Reader bound to an immutable Git tree, not the verifier worktree.
 */
export function scriptedCorpusInputs(profile,file)
{
	assert.ok(["python","ruby"].includes(profile));
	const py=profile==="python",ext=py?".py":".rb",sourceName=profile+ext,paths={},inputs={},sources={};
	const sections=file("docs/consume/"+profile+".md").split("### Structured callback values\n");assert.equal(sections.length,2);
	const section=sections[1].split("\n### ")[0],blocks=[...section.matchAll(new RegExp("^```"+profile+"\n([^]*?)\n```$","gmu"))];
	assert.equal(blocks.length,1);assert.ok(blocks[0][1].includes(py?"from lean_structured import":'require "lean_bridge/structured"'));
	let values;
	for(const [f,prefix] of [["callables","callable"],["compounds","compound"],["structured-callables","structured-callable"]])
	{
		const dir="tests/fixtures/"+prefix+"-consumers/",s=inputs[f]={},names=[sourceName];
		if(f==="structured-callables")
		{
			names.push(profile+"-faults"+ext,profile+"-values"+ext);if(py)names.push("python-typed.py");
			s.example=sha256(blocks[0][1]);values=file(dir+profile+"-values"+ext);
		}
		else if(!py&&f==="compounds")names.push("ruby-faults.rb");
		paths[f]="tests/"+profile+"-"+f+".test.mjs";s.test=sha256(file(paths[f]));
		sources[f]=file(dir+sourceName);s.callers=Object.fromEntries(names.map(n=>[n,sha256(file(dir+n))]));
	}
	return {paths,inputs,sources,values};
}
