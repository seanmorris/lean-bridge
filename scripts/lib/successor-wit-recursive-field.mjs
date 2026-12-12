/** @file Verify the recursive field of the public Envelope in both the compiled WIT component and its installed host. */
import assert from "node:assert/strict";
import {cp,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {recursiveReviewedIr} from "../../tests/helpers/recursive-fixture.mjs";
import {recursiveFieldSites} from "./candidate-portable-recursive-field.mjs";
import {singleWitCallerEvidence} from "./successor-wit-container-fields.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";
import {witTypeDefinition as type} from "./successor-wit-type.mjs";

const name="recursive",stem=name+"-1.0.0-wit-wasi",moduleName="Recursive";
const trees={"ordinary-source": "0bb0106d02714ca5ad5d8515cf04882bdb35f65e9989d1146c0fbf8a8ffc211b","reviewed-ir": "13f955574f5900869922a248f86e63a9997dc61cd453a56c73c67aee0bdb51fe"};
const caller="734164b732baa9419380fa316f3e81698b25c3128403e529f42fef75fd443ec9";
const review=()=>{const ir=recursiveReviewedIr();assert.equal(sha256(canonicalJson(ir)),"7e9a6b7e08de56aa8921798e0170af918c341d36d2bf74f293025de6485596c5");return ir;};
const config=route=>{
	assert.ok(Object.hasOwn(trees,route));return {schemaVersion: 1,modules: [moduleName],targets: {"wit-wasi": {name,version: "1.0.0"}},...route==="ordinary-source"?{exports: review().declarations.map(d=>d.source.declaration)}:{}};
};
const prepare=async(root,project,route,save)=>{
	await cp(join(root,"tests/fixtures/onboarding/npm-recursive"),project,{recursive: true});
	await save(join(project,"lean-bridge.exports.json"),config(route));if(route==="reviewed-ir")await save(join(project,"reviewed.binding-ir.json"),review());
};
const programs=async()=>{
	const original=await readFile(new URL("../../tests/fixtures/successor-recursive-field/wasmtime.c",import.meta.url));assert.equal(sha256(original),caller);return {original};
};
const inspect=(dir,route,blobs=join(dir,"handoff"))=>inspectWitValuePackage(dir,route,blobs,{
	name
	, module: moduleName
	, lean: "e63ad95cf9c5cea264803a470498b0e2c6a1b419382d671894785e3b998009f3"
	, expected: review()
	, tree: trees[route]
	, config: config(route)
	, contract: recursiveFieldSites
});
const signatures=doc=>{
	const deref=r=>type(doc,r),field=(t,n)=>{
		const matches=t.kind.record.fields.filter(f=>f.name===n);assert.equal(matches.length,1,n);return deref(matches[0].type);
	};
	for(const side of ["native","api"])
	{
		const interfaces=doc.interfaces.filter(i=>i.name===side);assert.equal(interfaces.length,1);const fs=interfaces[0].functions;
		const wrapper=f=>{assert.equal(f.kind,"freestanding");assert.equal(f.params.length,1);const t=deref(f.result);assert.equal(t,deref(f.params[0].type));return t;};
		const env=wrapper(fs.envelope),tree=wrapper(fs.tree),arena=field(env,"nodes"),treeRef=field(tree,"root");
		assert.equal(arena,field(tree,"nodes"));const node=ref=>{
			const index=/^lb-graph-ref(\d+)$/u.exec(ref.name);assert.ok(index);assert.deepEqual(ref.kind.record.fields,[{name: "index",type: "u32"}]);
			return deref(field(arena,"nodes"+index[1]).kind.list);
		};
		assert.equal(field(node(field(env,"root")),"tree"),treeRef);const cases=node(treeRef).kind.variant.cases;
		assert.deepEqual(cases.map(c=>c.name),["branch","leaf"]);
		const children=field(deref(cases[0].type),"children");assert.equal(deref(node(children).kind.list),treeRef);
	}
};
const value={children: 2,retainedLeaf: 73},parseOutput=s=>{assert.equal(s,"recovered branch: 2 children, retained leaf: 73\n");return value;};
const checked=singleWitCallerEvidence({name,stem,trees,caller: ()=>caller,contract: ()=>recursiveFieldSites(review()),value,sites: route=>["wit-wasi/recursive/"+route+"/field"]});
export const witRecursiveFieldSuite={name,stem,trees,label: "Recursive field WIT",scope: "successor-wit-recursive-field",review,prepare,programs,inspect,signatures,parseOutput,...checked};
