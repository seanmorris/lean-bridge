/** @file Validate direct Fin semantics separately for every public Python, Ruby and Rust installation. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinContract} from "./candidate-direct-fin.mjs";
import {directPortable,portableFinBoundCallers,portableFinOutput,portableFinTrees} from "./candidate-direct-fin-portable.mjs";

const hash=v=>sha256(canonicalJson(v)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export const portableFinApiHashes={python: "09afbfc9343f0ae2fef88f179ce15dba389db8aa47992db3f0e9e5ccf671ca90",ruby: "5f36b5341afe367b87cdd19aa5fdf38a1d6c36edb85b8b8a1f041d744eca26a1",rust: "884b755fab48ab4eaa9ebdb77478e929fe7e7d08ad175c84af347c542e65fc51"};
/**
 * Match all seven published declarations to their argument and result bounds, including result-only wrap.
 *
 * @param profile - Selected host and toolchain profile.
 * @param text - Public interface text from the installed package.
 * @param contract - Expected public operation and value types.
 */
export function checkPortableFinApi(profile,text,contract=directFinContract)
{
	const found={};
	for(const [name,{parameters,result}] of Object.entries(contract))
	{
		const method=name.split(".")[1].replace(/[A-Z]/gu,s=>"_"+s.toLowerCase());
		const args=parameters.map((_,i)=>"arg"+i),bound=f=>f.kind==="fin-parameter"?args[f.parameter]:f.bound,summary=[...parameters.flatMap((f,i)=>f?[args[i]+" < "+bound(f)]:[]),...result?["result < "+bound(result)]:[]].join("; ");
		const docs="Checked Lean Fin bounds: "+summary+".",type=i=>method==="label"&&i===parameters.length-1?"str":"int";
		const form=profile==="python"?"def "+method+"("+args.map((a,i)=>a+": "+type(i)).join(", ")+") -> "+(method==="label"?"str":"int")+":\n    \"\"\""+docs+"\"\"\""
			:profile==="ruby"?"    # "+docs+"\n    def "+method+"("+args.join(", ")+")"
				:"/// "+docs+"\npub fn "+method+"("+args.map((a,i)=>a+": &"+(type(i)==="str"?"str":"BigUint")).join(", ")+") -> Result<"+(method==="label"?"String":"BigUint")+", Error>";
		assert.ok(["python","ruby","rust"].includes(profile));assert.equal(text.split(form).length,2,profile+" published signature: "+form);found[method]=form;
	}
	return hash(found);
}

/**
 * Recompute the hosted semantic digest only after checking both installations of every shipped package.
 *
 * @param trial - Recorded application trial.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 * @param lane - Target-specific installation and verification settings.
 */
export function portableDirectFinTrial(trial,route,pass,release,packages,lane={hosts: directPortable,trees: portableFinTrees,api: portableFinApiHashes,bounds: portableFinBoundCallers,output: portableFinOutput,success: h=>h+"-fin-ok"})
{
	assert.deepEqual([trial.route,trial.pass,trial.release],[route,pass,release]);assert.equal(release.sourceTree,lane.trees[route]);
	const hosts=Object.keys(lane.hosts).sort();assert.deepEqual(Object.keys(trial.clients).sort(),hosts);const observations={};
	for(const [h,{target,checks,source}] of Object.entries(lane.hosts))
	{
		const rows=trial.clients[h],p=packages[h],art=release.archives[target];assert.equal(rows.length,h==="python"?2:1);
		assert.equal(p.archive,art.sha256);assert.equal(p.api,lane.api[h]);for(const k of ["archive","implementation","inner","fileSet","runtime","adapter"])digest(p[k]);
		if(h==="python")
		{
			assert.deepEqual(rows.map(x=>x.version),["3.11.18","3.12.16"]);assert.notEqual(rows[0].interpreter,rows[1].interpreter);
			assert.deepEqual(rows.map(x=>[x.inner,x.requires,x.resolvedOffline]),rows.map(()=>[p.inner,p.requires,true]));
			assert.deepEqual(rows[0].dependency,p.dependency);assert.equal(rows[1].dependency,null);
		}
		for(const row of rows)
		{
			assert.deepEqual([row.archive,row.source,row.bounds],[art.sha256,source,lane.bounds[h]]);
			const outputs=[lane.success(h)+":"+checks+"\n",lane.output];assert.deepEqual(row.observations,[false,true].map(relocated=>({relocated,outputs})));
			if(h==="rust")
			{
				assert.equal(row.registry,release.vendor.sha256);assert.equal(row.sourceRemoved,true);digest(row.lock);
				for(const bin of ["consumer","bounds"])digest(row.executables[bin]);assert.notEqual(row.executables.consumer,row.executables.bounds);
			}
			else digest(row.interpreter);
		}
		observations[h]=rows.map(({archive,source,bounds,observations})=>({archive,source,bounds,observations}));
	}
	return {semantic: hash({release,observations}),original: hash(trial)};
}
