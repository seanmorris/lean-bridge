/** Bind local results to package receipts, staged sources, callers and license bytes. */
import {createHash} from "node:crypto";
import {existsSync,readFileSync,readdirSync,statSync} from "node:fs";
import {basename,resolve,join} from "node:path";
import assert from "node:assert/strict";
import {root} from "../cases.mjs";

const [folder,location,controls]=process.argv.slice(2);
const evidence=resolve(folder||"evidence");
const packages=resolve(location||"packages");
if(location)assert.ok(existsSync(packages));
const read=(p)=>JSON.parse(readFileSync(p));
const sha=(p)=>createHash("sha256").update(readFileSync(p)).digest("hex");
const paths=["web","stream","views","reviewed","indexed","base-indexed","python","base-python"];
const data=p=>read(join(evidence,p+".json"));
const before=p=>read(join(import.meta.dirname,"../evidence",p+".json"));
const native=before("staging/native");
const writer=sha(join(import.meta.dirname,"../followup/writer.patch"));
const dump="L4YAML/Output/Dump.lean";
const seen={};
const unchanged=(s,t,exceptions)=>{
    assert.deepEqual(s.inputs,t.inputs);
    assert.deepEqual(Object.keys(s.outputs),Object.keys(t.outputs));
    assert.deepEqual(Object.keys(s.outputs).filter(k=>s.outputs[k]!==t.outputs[k]).sort(),exceptions.sort());
};
for(const name of paths){
    const record=data("source/"+name);
    assert.equal(record.revision,native.revision);
    assert.equal(record.writer,name.startsWith("base-")?undefined:writer);
    for(const [path,hash] of Object.entries(record.inputs))assert.equal(native.inputs[path],hash,path);
    if(name==="base-python")for(const [path,hash] of Object.entries(record.inputs))assert.equal(record.outputs[path],hash);
    if(name==="web"||name==="views"||name==="reviewed")unchanged(record,before("staging/src-"+name),[dump]);
    if(name==="stream")unchanged(record,data("source/web"),["Yaml.lean"]);
    if(name==="python"||name==="indexed")unchanged(record,data("source/base-"+name),[dump]);
    if(name==="indexed"||name==="views"||name==="reviewed")assert.equal(record.outputs[dump],data("source/web").outputs[dump]);
    const receipt=data("receipts/"+name);
    assert.equal(receipt.kind,"lean-bridge-package-set-receipt");
    const py=name.endsWith("python");
    assert.equal(receipt.packages.length,py?1:2);
    const product=py?"yaml-pilot":name.endsWith("indexed")?"@lean-bridge/l4yaml":
        ["views","reviewed"].includes(name)?"@lean-bridge/yaml-views":"@lean-bridge/yaml";
    seen[name]=[];
    for(const pkg of receipt.packages){
        assert.equal(pkg.name,pkg.role==="runtime"?"@lean-bridge/runtime":product);
        assert.equal(pkg.artifacts.length,1);
        const a=pkg.artifacts[0];
        if(pkg.role==="runtime")assert.equal(a.sha256,before("ordinary").packages[2]);
        else seen[name].push(a.sha256);
        if(existsSync(packages)){
            const file=join(packages,name,basename(a.path));
            assert.equal(statSync(file).size,a.bytes,file);
            assert.equal(sha(file),a.sha256,file);
        }
    }
    assert.equal(seen[name].length,1);
    if(existsSync(packages))assert.equal(sha(join(packages,name,"LICENSE")),data("python").license);
}
const hash=name=>seen[name][0];
assert.equal(new Set(paths.map(hash)).size,paths.length);
assert.deepEqual(data("control"),before("ordinary"));
const runtime=data("control").packages[2];
for(const [name,copy,view] of [["writeronly","web","views"],["ordinary","stream","views"],["reviewed","stream","reviewed"]]){
    const rec=data(name);
    assert.deepEqual(rec.packages,[hash(copy),hash(view),runtime]);
    assert.deepEqual(rec.callers,data("control").callers);
}
for(const prefix of ["","base-"]){
    const pilot=data(prefix+"indexed"), wheel=data(prefix+"python");
    assert.deepEqual(pilot.packages,[hash(prefix+"indexed"),runtime]);
    assert.deepEqual(wheel.packages,[hash(prefix+"python")]);
    assert.equal(wheel.license,data("python").license);
    assert.equal(wheel.callers["consumer.py"],sha(join(root,"integrations/l4yaml/consumer.py")));
    assert.equal(pilot.callers["pilot.mjs"],sha(join(import.meta.dirname,"pilot.mjs")));
    assert.equal(wheel.libc,"glibc 2.41");
    assert.equal(wheel.python,"Python 3.11.2");
    assert.deepEqual(data(prefix+"python312"),{...wheel,python:"Python 3.12.14"});
}
if(controls)for(const [i,kind] of ["web","ordinary"].entries()){
    const dir=resolve(controls,kind);
    const files=readdirSync(dir).filter(n=>n.endsWith(".tgz")).sort();
    assert.deepEqual(files.map(n=>sha(join(dir,n))),[data("control").packages[i],runtime]);
}
const record=name=>readFileSync(join(evidence,"upstream",name+".txt"),"utf8");
const draft=readFileSync(join(import.meta.dirname,"upstream-review.md"),"utf8");
assert.ok(draft.startsWith(record("final-diff")+"\n"));
assert.ok(record("final-diff").includes(native.revision));
const codes=new Map(record("exits").trim().split("\n").map(line=>line.split(" ").slice(1)));
for(const step of ["check-theorem-keyword","check-reflection-index","check-doc-graphs","check-closure-log",
    "check-scripts-lean","focused-build","dashboard","dumper","axioms","final-diff"])
    assert.equal(codes.get(step),"0",step);
assert.equal(codes.get("final-vocab"),"1");
assert.match(record("final-vocab"),/GATE-PIN DISAGREES/);
assert.equal(record("final-vocab").match(/^  UNRESOLVED /gm)?.length,112);
assert.ok(record("dumper").endsWith(readFileSync(join(import.meta.dirname,"../followup/fixed/report.txt"),"utf8")));
const failures=readFileSync(join(evidence,"negative.txt"),"utf8");
assert.equal(failures.match(/^Tests\/Guards\/Dump\.lean:\d+:\d+: error:/gm)?.length,12);
for(const [file,expected] of Object.entries(data("control").callers))
    assert.equal(sha(file==="client.mjs"?join(import.meta.dirname,"..",file):join(root,file)),expected);
console.log("Verified eight source closures, package receipts, common runtime and installed caller hashes.");
