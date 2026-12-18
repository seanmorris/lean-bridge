/** @file Run the original public HostNull caller on one independently installed interpreter/profile. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {runScriptingNullLanguage,runScriptingNullPerl} from "./lib/candidate-scripting-null-clients.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {checkCpanResolution} from "./lib/successor-perl-corpus.mjs";
import {scriptingExtensions} from "./lib/candidate-scripting-null-author.mjs";
const [cwd,root,fingerprint,profile,indexText,...extra]=process.argv.slice(2),index=Number(indexText);
assert.ok(!extra.length&&Object.hasOwn(scriptingExtensions,profile)&&Number.isInteger(index));
const input=await readFile(join(root,"comparison.json"));assert.equal(sha256(input),fingerprint);
const c=JSON.parse(input),load=p=>import(pathToFileURL(join(cwd,p))),handoff=join(root,"handoff");
const path="tests/fixtures/host-null-consumers/"+profile+"."+scriptingExtensions[profile],caller=await readFile(join(cwd,path));assert.equal(sha256(caller),c.inputs[path]);
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
assert.equal(result.receiptSha256,c.builds[0].receipt);assert.deepEqual(c.builds[0],c.builds[1]);
let observation;
if(profile==="perl")
{
	const ref=c.runs.perl[index],{configuration,mode}=ref,command=join(process.env.LEAN_BRIDGE_CPAN_TOOLCHAINS,configuration,"bin/perl"),packages=receipt.packages.filter(p=>p.target==="cpan");
	const output=await mkdtemp(join(tmpdir(),"lb-independent-null-perl-"));
	try
	{
		const row=await runScriptingNullPerl({load,configuration,mode,command,handoff,packages,caller,output,resolveComponent: resolveCpanComponent});
		const proof=JSON.parse(await readFile(join(output,"component-only.json"))),tools=[];
		for(const p of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])tools.push(sha256(await readFile(p))+"  "+p);
		checkCpanResolution(proof,packages,"LeanBridge::HostNullDemo",tools);assert.equal(sha256(canonicalJson(proof)),row.resolution);
		for(const role of ["runtime","component"])
		{
			const trace=JSON.parse(await readFile(join(output,role+"-trace.json")));assert.equal(trace.nativePayloadUnchanged,true);
			assert.equal(sha256(canonicalJson(trace)),row.traces[role].trace);
		}
		observation={row,proof,tools};
	}
	finally
	{await rm(output,{recursive: true});}
}
else
{
	const py=profile==="python",env=process.env,targets=receipt.packages.filter(p=>p.target===(py?"pypi":"rubygems"));assert.equal(targets.length,1);
	assert.ok(py?(index===0||index===1):index===0);
	const command=py?JSON.parse(env.LEAN_BRIDGE_COLLECTION_PYTHONS)[index]:env.LEAN_BRIDGE_RUBY,version=py?c.tools.python[index]:c.tools.ruby;
	observation=await runScriptingNullLanguage({load,profile,command,version,gemCommand: env.LEAN_BRIDGE_GEM,handoff,pkg: targets[0],caller,named: true});
}
console.log(JSON.stringify(observation));
