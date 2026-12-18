/** @file Resolver checks are synthetic; real field credit still needs independently executed release archives. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {installNamedReleaseGem} from "../scripts/lib/successor-scripting-null-install.mjs";
for(const name of ["host-null-demo-api","lean_bridge_owned_checked_records","lean_bridge_owned_checked_records-result-only"])
	test("stock RubyGems request preserves the published coordinate "+name,async t=>{
		const root=await mkdtemp(join(tmpdir(),"lb-gem-coordinate-"));t.after(()=>rm(root,{recursive: true}));const feed=join(root,"feed"),gems=join(root,"gems"),specs=join(gems,"specifications"),full=name+"-1.0.0-x86_64-linux",archive=join(feed,full+".gem");
		await mkdir(feed);await mkdir(specs,{recursive: true});await writeFile(archive,"synthetic unit archive");await writeFile(join(specs,full+".gemspec"),"synthetic unit spec");const calls=[];
		const runGem=async(args,cwd)=>{assert.equal(cwd,feed);calls.push(args);return args[0]==="install"?{stdout: "Successfully installed "+full+"\n1 gem installed\n",stderr: ""}:{stdout: "3.5.24\n",stderr: ""};};
		const r=await installNamedReleaseGem(name,{root,gems,archive,archiveSha256: "a".repeat(64),runGem});assert.deepEqual(r.requested,[name+"=1.0.0"]);assert.equal(calls[0].at(-1),name);assert.ok(calls[0].includes("--local"));assert.deepEqual(calls[1],["--version"]);
	});
test("the gem-coordinate extension does not permit paths, spaces, switches or empty coordinates",async()=>{
	for(const name of ["../foreign","x/foreign","--source","with space","","owned;echo"])
		await assert.rejects(installNamedReleaseGem(name,{}));
});
