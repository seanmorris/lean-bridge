/** Build a local candidate against the existing host toolchain and verify all archives. */
import {refinementEngineTransport} from "../../../../tests/helpers/refinement-engine.mjs";
import {buildCanonicalProject} from "../../../../src/build/canonical-build.mjs";
import {verifyPackageSetReceipt} from "../../../../src/release/package-set-receipt.mjs";
import {execFileSync} from "node:child_process";
import {readFileSync,copyFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const [source,output,route="ordinary"]=process.argv.slice(2);
const projectRoot=resolve(source), outputRoot=resolve(output);
assert.ok(["ordinary","reviewed"].includes(route));
if(route==="reviewed"){
    const dir=resolve(import.meta.dirname,"../../m6/browser/yaml");
    for(const f of ["lean-bridge.exports.json","reviewed.binding-ir.json"])
        copyFileSync(join(dir,f),join(projectRoot,f));
}
// Primitive npm uses the repository's local test engine. Its backend field
// does not establish build isolation. Owned components use the host engine.
const owned=JSON.parse(readFileSync(join(projectRoot,"lean-bridge.exports.json"))).modules[0]==="YamlViews";
const backend=owned?{environment:process.env}:{
    runner:refinementEngineTransport({externalEngine:null}),
    environment:{...process.env,LEAN_BRIDGE_BUILD_BACKEND:"auto"}
};
await buildCanonicalProject({projectRoot,outputRoot,targets:["npm"],...backend,
    onProgress:m=>console.log(m.message)});
const folder=owned?outputRoot:join(outputRoot,"packages/npm");
if(!owned)execFileSync(process.execPath,["scripts/build-component-npm-package.mjs","--bundle",join(outputRoot,"bundle"),
    "--runtime",process.env.LEAN_BRIDGE_RUNTIME_ROOT,"--output",folder],{stdio:"inherit"});
const receiptPath=join(folder,"package-set-receipt.json");
await verifyPackageSetReceipt({receiptPath});
for(const pkg of JSON.parse(readFileSync(receiptPath)).packages)for(const item of pkg.artifacts) {
    const bytes=readFileSync(join(folder,item.path));
    assert.equal(createHash("sha256").update(bytes).digest("hex"),item.sha256);
    console.log(item.path,bytes.length,item.sha256);
}
