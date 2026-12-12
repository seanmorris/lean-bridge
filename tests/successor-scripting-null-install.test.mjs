/** @file A file installation or separately requested runtime is not evidence of resolving the component by name. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkNamedNullInstall,namedNullWheelReport} from "../scripts/lib/successor-scripting-null-install.mjs";

test("pip selects one exact non-yanked wheel by requirement from the closed feed",()=>{
	const file="host_null_demo_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl",path="/feed/"+file,digest="a".repeat(64);
	const item={requested: true,is_direct: false,is_yanked: false,metadata: {name: "host-null-demo-api",version: "1.0.0"},download_info: {url: "file://"+path,archive_info: {hashes: {sha256: digest}}}};
	const r={version: "1",pip_version: "24.0",install: [item]};
	const proof=namedNullWheelReport(r,path,digest);checkNamedNullInstall("python",proof,digest);
	assert.ok(!JSON.stringify(proof).includes("/feed/"));
	for(const change of [v=>{v.install[0].is_direct=true;},v=>{v.install[0].requested=false;},v=>{v.install[0].is_yanked=true;},v=>{v.install.push(item);},v=>{v.install[0].download_info.url="file:///another/"+file;},v=>{v.install[0].metadata.requires_dist=["unrelated"];}])
	{const bad=structuredClone(r);change(bad);assert.throws(()=>namedNullWheelReport(bad,path,digest));}
	assert.throws(()=>checkNamedNullInstall("python",{...proof,requested: [file]},digest));
	assert.throws(()=>checkNamedNullInstall("python",proof,"b".repeat(64)));
});
test("RubyGems must install one named native gem and its expected specification",()=>{
	const full="host-null-demo-api-1.0.0-x86_64-linux",digest="b".repeat(64);
	const r={requested: ["host-null-demo-api=1.0.0"],file: full+".gem",selected: "host-null-demo-api",version: "1.0.0",archive: digest,manager: "gem",toolVersion: "3.5.0",stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]};
	checkNamedNullInstall("ruby",r,digest);
	for(const bad of [{...r,requested: [r.file]},{...r,specs: [...r.specs,"other.gemspec"]},{...r,stdout: ""},{...r,file: "other.gem"}])
		assert.throws(()=>checkNamedNullInstall("ruby",bad,digest));
});
