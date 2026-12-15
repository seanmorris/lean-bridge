/** @file Validate fresh stock installs of the authenticated wheel, gem and CPAN pair on every declared interpreter. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {checkScriptingLanguageReceipt} from "./candidate-scripting-null-replay.mjs";
import {checkNamedNullInstall} from "./successor-scripting-null-install.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
/**
 * A rebuild of the interpreter or package manager may have its own digest/version.
 * Archive selection, installed paths, ABI, public results and loader traces must still agree.
 *
 * @param row - Authenticated hosted executions of the same package on one author route.
 * @param fresh - Fresh public application runs outside the original build.
 */
export function checkFreshScriptingNull(row,fresh)
{
	assert.deepEqual(Object.keys(fresh).sort(),["perl","python","ruby"]);
	for(const p of ["python","ruby"])
	{
		const hosted=p==="python"?row.runs.python:[row.runs.ruby],versions=p==="python"?row.tools.python:[row.tools.ruby];
		assert.equal(fresh[p].length,hosted.length);
		for(const [i,v] of fresh[p].entries())
		{
			const h=hosted[i];checkScriptingLanguageReceipt(p,v,row.packages[p],h.caller,versions[i]);checkNamedNullInstall(p,v.resolution,h.archive);
			if(p==="python")assert.equal(v.resolution.report.environment.python_full_version,versions[i]);
			assert.deepEqual([v.first,v.relocated],[h.first,h.relocated]);
		}
	}
	assert.equal(fresh.perl.length,8);
	for(const [i,{row: v,proof,tools}] of fresh.perl.entries())
	{
		const h=row.runs.perl[i];assert.deepEqual([v.configuration,v.mode,v.abi,v.first,v.relocated,v.caller],[h.configuration,h.mode,h.abi,h.first,h.relocated,h.caller]);
		assertCheckedRecordPerlIdentity(h.configuration,v.interpreter.identity);assert.equal(v.interpreter.configuration,h.configuration);
		assert.match(v.interpreter.executableSha256,/^[a-f0-9]{64}$/u);assert.match(v.files,/^[a-f0-9]{64}$/u);
		checkCpanResolution(proof,row.resolver.packages,"LeanBridge::HostNullDemo",tools);assert.equal(sha256(canonicalJson(proof)),v.resolution);
		for(const role of ["runtime","component"])
		{
			const t=v.traces[role];assert.deepEqual([t.archive,t.operation],[row.packages.perl[role].archive,h.traces[role].operation]);
			assert.match(t.trace,/^[a-f0-9]{64}$/u);assert.match(t.receipt,/^[a-f0-9]{64}$/u);
		}
	}
	assert.equal(new Set(fresh.perl.map(v=>v.row.interpreter.executableSha256)).size,4);
}
/**
 * Supply an allow-listed environment to the independent client; never pass credentials to it.
 *
 * @param cwd - Clean checkout supplying the public caller.
 * @param root - One original uploaded release set.
 * @param row - Corresponding previously authenticated hosted execution.
 */
export function reinstallScriptingNullClients(cwd,root,row)
{
	const env=Object.fromEntries(["TMPDIR","LEAN_BRIDGE_COLLECTION_PYTHONS","LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_CPAN_TOOLCHAINS"].map(k=>[k,process.env[k]]));env.PATH="/usr/bin:/bin";
	const script=fileURLToPath(new URL("../reinstall-scripting-null-host.mjs",import.meta.url)),fresh={python: [],ruby: [],perl: []};
	for(const [p,count] of [["python",2],["ruby",1],["perl",8]])
	{
		const wrapper=JSON.parse((p==="perl"?process.env.LEAN_BRIDGE_PERL_RUNNER_JSON:process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON)??"[]");
		assert.ok(Array.isArray(wrapper)&&wrapper.every(s=>typeof s==="string"));if(wrapper.length)assert.ok(isAbsolute(wrapper[0]));
		for(let i=0;i<count;i++)
		{
			const [cmd,...args]=[...wrapper,process.execPath,script,cwd,root,row.comparison,p,String(i)];
			fresh[p].push(JSON.parse(runCleanStockApplication(cmd,args,{env,cwd,timeout: 600000,maxBuffer: 4<<20})));
			console.log(row.route+" "+p+" "+(i+1)+"/"+count+": ran installed and relocated HostNull caller");
		}
	}
	checkFreshScriptingNull(row,fresh);return fresh;
}
