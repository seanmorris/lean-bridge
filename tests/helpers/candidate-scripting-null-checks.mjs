/** @file Scripting HostNull observations must load the real relocated package, not an author's API. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkScriptingNullOutput} from "../../scripts/lib/candidate-scripting-null-clients.mjs";

test("a moved scripting application must load its API from the selected venv, gem or CPAN install",()=>{
	const paths={python: "venv/lib/python3.11/site-packages/lean_host_null_demo/__init__.py",ruby: "gems/gems/host-null-demo-api-1.0.0/lib/lean_bridge/host_null_demo.rb",perl: "installed/lib/perl5/LeanBridge/HostNullDemo.pm"};
	for(const [profile,path] of Object.entries(paths))
	{
		const normalized={checks: 36,api: path,[profile]: "pinned"};if(profile==="ruby") normalized.gem_root="gems/gems/host-null-demo-api-1.0.0";
		for(const root of ["/private/original","/private/moved"])
		{
			const expected={...normalized,api: root+"/"+path};if(profile==="ruby") expected.gem_root=root+"/"+normalized.gem_root;
			const check=(o,stderr="")=>checkScriptingNullOutput(profile,{stdout: JSON.stringify(o),stderr},root,"pinned");
			assert.deepEqual(check(expected),normalized);
			for(const changes of [{checks: 35},{api: root+"-sibling/"+path},{api: root+"/dir/../"+path},{[profile]: "system"}]) assert.throws(()=>check({...expected,...changes}));
			assert.throws(()=>check(expected,"warning"));if(profile==="ruby") assert.throws(()=>check({...expected,gem_root: root+"/another-gem"}));
		}
	}
});
