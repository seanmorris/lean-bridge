/** @file Preserve the local Watch post-link deployment finding without granting a full WIT signature receipt. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const cursorStudyDigest="55d061bf1795dfabdb7b79f16a367c9da18b453fff388644fa4e8ef85c55a5ec";
/**
 * Check two independent compiles for each route and ABI; separate the runner, linked binary and relinked control.
 *
 * @param raw - Original local observation.
 */
export function cursorDeployment(raw)
{
	assert.equal(sha256(raw),cursorStudyDigest);
	return checkCursorProfiles(JSON.parse(raw));
}
/**
 * Compare the four author/ABI combinations and their respective clean rebuilds.
 *
 * @param r - Parsed Watch investigation.
 */
export function checkCursorProfiles(r)
{
	const author=sha256(canonicalJson(r.author)),client=sha256(canonicalJson(r.client));
	assert.deepEqual([r.scope,r.candidate,r.author.candidate,r.client.candidate],
		["local-watch-cursor-post-link-relocation",corpusCandidate,corpusCandidate,corpusCandidate]);
	assert.deepEqual(r.rounds,[{name: "first",author,client},{name: "second",author,client}]);
	const observed=[],keys=[];
	for(const [mode,profile] of [["canonical","native-wit-canonical-task-v1"],["pollable","native-wit-task-v1"]])
	{
		for(const route of ["ordinary","reviewed"])
		{
			const key=mode+"-"+route,a=r.author.rows[key],c=r.client.rows[key],m=c.checks;
			keys.push(key);
			assert.deepEqual(a,{archive: c.archive,profile,receipt: c.receipt,tree: c.tree});
			assert.equal(c.profile,profile);
			assert.deepEqual([c.api,c.reviewed],[r.author.reviews[mode].api,route==="reviewed"?r.author.reviews[mode].source:null]);
			if(mode==="canonical")
			{
				assert.deepEqual([m.before,m.after,m.relocated,m.runpath],["4","4",true,["$ORIGIN/../lib"]]);
				assert.equal(m.guest,"36041830c08c0aea959b6796c59cff2852e45f6c2d1a5d3f354ed912faaff6df");
				observed.push({profile,route,before: "passed",afterMove: "passed",entry: "bin/watch-run"});
			}
			else
			{
				assert.deepEqual([m.before,m.relocated,m.exit,m.unresolved,m.relinked,m.runpath],[
					"pollable cursor: item, end, IO error, typed error, four closes"
					, false,127,"libwatch_wasmtime.so",m.before
					, ["<original-app>/sdk/lib/pkgconfig/../../lib"]
				]);
				observed.push({profile,route,before: "passed",afterMove: "loader-failure",exit: m.exit,unresolved: m.unresolved,relinked: "passed"});
			}
		}
	}
	assert.deepEqual(Object.keys(r.author.rows).sort(),keys);assert.deepEqual(Object.keys(r.client.rows).sort(),keys);
	for(const k of ["tree","archive","receipt"])assert.equal(new Set(keys.map(id=>r.author.rows[id][k])).size,4);
	return {receipt: "wit-cursors-local",sha256: cursorStudyDigest,scope: "local-only",contributesInstalledRows: 0,observed};
}
