/** @file An edit elsewhere on the consumer page does not imply that its checked Perl example changed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const perlRecursiveHistoryPin="f61ed34c70ec357079b2e3983086c90c8af93c26dc88537cf97292cf385be5c3";
/**
 * Compare repaired recursive Perl inputs with the retained applications and probes.
 *
 * @param history - Original producer records before the repair.
 * @param options - Original Perl project trees, programs and observed call sites.
 * @param options.trees - Expected project tree identities.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.programs - Original client programs.
 * @param options.probes - Boundary probes supplied by the fixture.
 * @param options.sites - Public call sites exercised by the client.
 * @param docs - Generated declarations and documentation under review.
 */
export function checkRepairedPerlRecursiveInputs(history,{trees,inputs,programs,probes,sites},docs)
{
	assert.equal(sha256(canonicalJson(history)),perlRecursiveHistoryPin);
	assert.deepEqual([trees,programs,probes],[history.trees,history.programs,history.probes]);
	const path="docs/consume/perl.md";assert.equal(history.inputs[path],"e6de09adabc3c5425d3f89a8f82651dab0cfe0702386de34bf695521b0eb5d1b");
	assert.deepEqual(inputs,{...history.inputs,[path]: "bd6501fc3c30c6e8cb938f5dd5b06764b6c44f56ee71272c48bb760672fa9ebb"});
	for(const r of history.rows)
	{
		assert.deepEqual(sites,r.sites);assert.equal(r.tree,trees[r.path]);
		assert.deepEqual(r.documentation,{authorSha256: sha256(docs.author),configurationSha256: sha256(docs.configuration),consumerSha256: sha256(docs.consumer),compiled: true,executed: true});
	}
}
