/** @file Bind full mathematical oracle transcripts to the public distributions chosen by pip and RubyGems. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {basename,isAbsolute} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
const floors={python: ["3.11.18","3.12.16"],ruby: ["3.3.12"]},hash=v=>sha256(canonicalJson(v)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const requests={
	shop: {python: "4e0278b56112a9bccbf147d7238c57bfd90ea6829ccd762a7ae8704ff1f6a2b9",ruby: "f8ebf1ebb6d118d430b05ebaf0d22ea7010400a6d5de30ffd7eff83001cb817a"}
	, telemetry: {python: "ac47dac682a2025c4c9a64f23bd798f05383d81608dfb1cece0c776b86db5de9",ruby: "20abedfad6bdc47d7a71b8e8ee2179adb1e4a64098b982885c6d7644c23910e7"}
};
/**
 * Check a real named deployment and its relocation against the originally authenticated oracle.
 *
 * @param key - Shop or Telemetry.
 * @param host - Python or Ruby.
 * @param original - Verified original hosted install, caller and public package identity.
 * @param observation - Full result from the hosted caller, verified against the independent Lean oracle.
 * @param trials - Independent installations on every required interpreter.
 */
export function checkScriptedOracleInstalls(key,host,original,observation,trials)
{
	assert.equal(hash(observation),original.observation);assert.deepEqual(trials.map(r=>r.version),floors[host]);
	const name=key+"-corpus",file=basename(original.archive.path);
	for(const r of trials)
	{
		assert.deepEqual([r.profile,r.module,r.archive,r.caller],[host,original.module,original.archive.sha256,original.caller]);
		assert.equal(r.request,requests[key][host]);
		for(const h of [r.interpreter,r.request,r.oracle,r.stages[0].inner])hex(h);
		const expected=hash({...observation,hostVersion: r.version});
		assert.deepEqual(r.stages,[false,true].map(relocated=>({relocated,inner: r.stages[0].inner,observation: expected})));
		const g=r.resolution;
		if(host==="python")
		{
			assert.equal(r.tool,"Python "+r.version);assert.match(g.pip,/^\d+(?:\.\d+)+$/u);assert.deepEqual(g.requested,[name+"==1.0.0"]);
			const component={name,version: "1.0.0",file,sha256: r.archive,requested: true};
			const dependency={name: "typing-extensions",version: "4.16.0",file: "typing_extensions-4.16.0-py3-none-any.whl",sha256: pythonTypingWheels["4.16.0"],requested: false};
			assert.deepEqual(g.selected,[component,...r.version==="3.11.18"&&r.requires.length?[dependency]:[]]);
			assert.deepEqual(r.requires,r.requires.length?['typing_extensions (<5,>=4.6); python_version < "3.12"']:[]);
		}
		else
		{
			const full=file.slice(0,-4);assert.ok(r.tool.startsWith("ruby 3.3.12 "));assert.match(g.toolVersion,/^\d+(?:\.\d+)+$/u);
			assert.deepEqual(g,{requested: [name+"=1.0.0"],selected: name,version: "1.0.0",file,archive: r.archive,manager: "gem",toolVersion: g.toolVersion,stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]});
		}
	}
	if(host==="python")
	{
		const [a,b]=trials;assert.notEqual(a.interpreter,b.interpreter);assert.deepEqual([a.oracle,a.request,a.requires,a.stages[0].inner],[b.oracle,b.request,b.requires,b.stages[0].inner]);
	}
}
/**
 * Run the stock package managers without passing registry credentials or author tool settings to the workers.
 *
 * @param root - Extracted original producer artifact.
 * @param key - Authenticated application name.
 * @param row - Original hosted consumer run.
 * @param original - Its checked receipt metadata.
 */
export function reinstallScriptedOracle(root,key,row,original)
{
	const host=row.profile,wrap=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");
	assert.ok(Array.isArray(wrap)&&wrap.every(s=>typeof s==="string"));if(wrap.length)assert.ok(isAbsolute(wrap[0]));
	const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_PYTHON_TYPING_WHEELS"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
	const commands=host==="python"?JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS):[process.env.LEAN_BRIDGE_RUBY];
	assert.equal(commands.length,floors[host].length);
	const script=fileURLToPath(new URL("../reinstall-scripted-oracle-host.mjs",import.meta.url));
	const trials=commands.map((cmd,i)=>{
		assert.ok(isAbsolute(cmd));const [exe,...args]=[...wrap,process.execPath,script,root,key,host,floors[host][i],cmd,...host==="ruby"?[process.env.LEAN_BRIDGE_GEM]:[]];
		const r=JSON.parse(runCleanStockApplication(exe,args,{env,timeout: 240000,maxBuffer: 4<<20}));assert.equal(r.oracle,hash(row.oracle));
		console.error(key+"/"+row.path+" "+host+" "+r.version+": installed by name and relocated");return r;
	});
	checkScriptedOracleInstalls(key,host,original,row.observation,trials);return trials;
}
