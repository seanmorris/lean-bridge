/** Standalone L4YAML candidate. Do not load the upstream Lake configuration. */
import {execFileSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join,dirname,resolve} from "node:path";
import assert from "node:assert/strict";
import {browserSource} from "./browser.mjs";

const [checkout, destination, mode="native", variant="base"] = process.argv.slice(2);
const base=process.env.YAML_BRIDGE_INPUTS || resolve(import.meta.dirname,"../../../..");
const demo=join(base,"demos/lean-yaml"), pilot=join(base,"integrations/l4yaml");
const revision="94150639e46ae891ca609d8e195138548af0dc36";
const get=path=>execFileSync("git",["-C",checkout,"show",revision+":"+path],{maxBuffer:16*1024*1024});
const sha=b=>createHash("sha256").update(b).digest("hex");
const file=(dir,name)=>readFileSync(join(dir,name),"utf8");
assert.ok(["native","web","views","indexed","python"].includes(mode));
assert.equal(get("lean-toolchain").toString().trim(),file(base,"lean-toolchain").trim());
const root=resolve(destination);
mkdirSync(root);
const put=(path,body)=>{
    mkdirSync(dirname(join(root,path)),{recursive:true});
    writeFileSync(join(root,path),body);
};
const inputs={},outputs={};
const queue=new Set();
function add(path,bytes) {
    put(path,bytes);
    outputs[path]=sha(bytes);
    for(const m of bytes.toString().matchAll(/^(?:(?:public|private|meta) )*import (?:all )?(L4YAML(?:\.\w+)+)$/gmu))
        queue.add(m[1]);
}
const native=mode==="native";
const indexed=mode==="indexed" || mode==="python";
const joined=variant==="stream";
const writer=variant==="writer" || joined;
assert.ok(variant==="base" || writer);
assert.ok(!joined || mode==="web" || mode==="native");
const entries=[];
if(!indexed){
    const src=file(demo,"Yaml.lean");
    assert.equal(sha(src),"8c7fc76dc5675ac0c39a21869f9a3491d93afb930c897a9f7540a44b2b56c438");
    if(!native)assert.equal(sha(file(pilot,"BrowserIndexes.lean")),"d1cc9f7b84ad8cb952d91734cf2e2f10ba3c1a50bad18675a533579cf765df09");
    const a=src.indexOf("/-!\n## Releasing the scanner state"), b=src.indexOf("/-- L4YAML's `Scanner.scan`");
    assert.ok(a>0 && b>a);
    const alias="namespace Loop\nopen L4YAML.Scanner\nabbrev run := scanLoop\ntheorem run_eq (fuel : Nat) (s : ScannerState) : run s fuel = scanLoop s fuel := rfl\nend Loop\n\n";
    let wrapper=src.slice(0,a).replace("a scanner loop proved\nequal to L4YAML's","L4YAML's scanner loop")+alias+src.slice(b);
    if(joined){
        const line=String.raw`out ++ "---\n" ++ text ++ "\n"`;
        assert.equal(wrapper.split(line).length,2);
        wrapper=wrapper.replace(line,String.raw`out ++ "---\n" ++ Dump.endLine text`);
    }
    add("Yaml.lean",wrapper);
    entries.push("Yaml");
}
if(native||indexed){
    add("Pilot.lean",file(pilot,"Pilot.lean"));
    entries.push("Pilot");
}
if(native || mode==="views"){
    add("YamlViews.lean",file(join(demo,"views"),"YamlViews.lean"));
    entries.push("YamlViews");
}
for(const name of queue) {
    const path=name.replaceAll(".","/")+".lean";
    const original=get(path);
    inputs[path]=sha(original);
    let bytes=original;
    // Patch upstream bytes before any browser-only transformations. The package
    // import closure includes the writer, but not the test or proof modules.
    if(writer && path==="L4YAML/Output/Dump.lean"){
        put(path,original);
        execFileSync("git",["apply","--include="+path,join(import.meta.dirname,"followup/writer.patch")],{cwd:root,env:{...process.env,GIT_CEILING_DIRECTORIES:dirname(root)}});
        bytes=readFileSync(join(root,path));
        assert.notEqual(sha(bytes),inputs[path]);
    }
    add(path,native||mode==="python"?bytes:browserSource(name,bytes));
}
for(const name of ["LICENSE","lean-toolchain"])put(name,get(name));
if(native) {
    put("lakefile.toml",'name = "candidate"\nversion = "0.1.0"\n'+[...entries,"L4YAML"].map(n=>'\n[[lean_lib]]\nname = "'+n+'"\n').join(""));
} else {
    const dir=indexed?pilot:demo;
    let lake=file(dir,"lakefile.toml");
    if(mode==="views")lake=lake.replace('name = "yaml"','name = "yamlviews"')+'\n[[lean_lib]]\nname = "YamlViews"\n';
    put("lakefile.toml",lake);
    const config=JSON.parse(file(mode==="views"?join(dir,"views"):dir,"lean-bridge.exports.json"));
    if(mode==="indexed")config.targets={npm:{name:"@lean-bridge/l4yaml",version:"0.1.0"}};
    put("lean-bridge.exports.json",JSON.stringify(config,null,2)+"\n");
}
writeFileSync(root+".json",JSON.stringify({revision,mode,inputs,outputs,...(writer?{writer:sha(readFileSync(join(import.meta.dirname,"followup/writer.patch")))}:{})},null,2)+"\n");
console.log(mode,queue.size,"upstream modules");
