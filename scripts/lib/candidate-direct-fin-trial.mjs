/** @file Validate direct Fin public calls and dispatch against independently inspected package bytes. */
import assert from "node:assert/strict";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {nativeFinDispatchColumns,nativeFinDispatchProbe,nativeFinDispatchInterposer} from "../../tests/helpers/native-fin-consumers.mjs";
import {nativeFinCountInterposerFor} from "../../tests/helpers/native-fin-dispatch.mjs";
import {cppFinDispatchExpected,cppFinDispatchProbe} from "../../tests/helpers/cpp-fin-dispatch.mjs";
import {directFinCDispatch} from "./candidate-direct-fin-dispatch.mjs";
import {directFinChecks,directFinCallers,directFinTrees} from "./candidate-direct-fin.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Tie original and relocated executions to the exact archive, actual source, and public API.
 *
 * @param trial - Recorded application trial.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 */
export function directFinTrial(trial,route,pass,release,packages)
{
	assert.deepEqual([trial.route,trial.pass,trial.release],[route,pass,release]);assert.equal(release.sourceTree,directFinTrees[route]);
	assert.deepEqual(Object.keys(trial.clients).sort(),Object.keys(directFinCallers));const normalized={};
	for(const [h,caller] of Object.entries(directFinCallers))
	{
		const {original,relocation: t,dispatch: d}=trial.clients[h],pkg=packages[h],{libraries,...id}=pkg;
		assert.deepEqual(original,{checks: directFinChecks[h],compilerFreePath: true,offlineInstall: true,consumerSha256: caller});
		assert.deepEqual([t.profile,t.source,t.binding,t.archive,t.runtime,t.header,t.fileSet,t.manifest],
			[h,caller,release.binding,release.archives[h].sha256,id.runtime,id.header,id.fileSet,id.manifest]);
		assert.deepEqual([t.compilerFreeExecution,t.runpath],[true,"$ORIGIN/lib"]);digest(t.executable);digest(t.compiler.sha256);assert.match(t.compiler.version,/^\d+(\.\d+)+$/u);
		assert.equal(t.runs.length,2);const [{libraries: loaded}]=t.runs;
		assert.deepEqual(loaded,[...new Set(loaded)].sort());assert.ok(loaded.every(n=>Object.hasOwn(libraries,"lib/"+n)));
		assert.ok(loaded.includes("libleanshared.so") && loaded.includes(h==="c"?"libnative_fin_gmp.so":"libnative_fin.so"));
		for(const [i,r] of t.runs.entries())assert.deepEqual(r,{relocated: i===1,libraries: loaded,stdout: "fin-ok:"+directFinChecks[h]+"\n"});
		assert.deepEqual(d.columns,nativeFinDispatchColumns);digest(d.executableSha256);
		if(h==="c")
		{
			assert.deepEqual(d.observed,directFinCDispatch);
			assert.deepEqual([d.probeSha256,d.interposerSha256],[sha256(nativeFinDispatchProbe()),sha256(nativeFinDispatchInterposer())]);
		} else
		{
			assert.equal(d.kind,"cpp-public-fin-entry-v1");assert.deepEqual(d.parameterNames,id.names);
			assert.deepEqual(d.observed,cppFinDispatchExpected(id.names));assert.deepEqual(d.libraries,libraries);
			assert.deepEqual([d.missingInstrumentRejected,d.repeatedColdProcess,d.installedFilesUnchanged,d.instrument],[true,true,true,"LD_PRELOAD"]);
			assert.deepEqual([d.probeSha256,d.interposerSha256,d.packageReceiptSha256],[sha256(cppFinDispatchProbe(id.names)),sha256(nativeFinCountInterposerFor("native-fin@1.0.0")),id.manifest]);
			assert.equal(d.definers.length,d.columns.length);for(const lib of d.definers)assert.ok(Object.hasOwn(libraries,lib));
		}
		normalized[h]={original,runs: t.runs,dispatch: d.observed};
	}
	return {semantic: hash({release,clients: normalized}),original: hash(trial)};
}
