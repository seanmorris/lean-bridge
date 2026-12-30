/** Install and relocate both packages. Only the installed API is available to each client. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync as read, mkdirSync, writeFileSync as write, renameSync, copyFileSync, realpathSync, rmSync } from "node:fs";
import { join } from "node:path";
import { digest } from "../../m3/common.mjs";
import * as dictionary from "../../m5/admit.mjs";
import * as live from "../../m6/live/admit.mjs";

const [route,copyDir,viewDir,work,tsc]=process.argv.slice(2);
const here=import.meta.dirname;
const trusted=live.policy(route);
const {base,release}=trusted;
const archives={};
for(const [dir,record] of [[copyDir,base],[viewDir,release]])
    assert.deepEqual(JSON.parse(read(join(dir,"release.json"))),record);
const platforms=["node-javascript","node-typescript"];
const stage=join(work,"stage"), root=join(work,"installed");
mkdirSync(stage,{recursive:true});
const env={PATH:"/usr/bin:/bin",HOME:work,LC_ALL:"C",TZ:"UTC",npm_config_update_notifier:"false",npm_config_userconfig:"/dev/null"};
const run=(prog,args,cwd=root)=>execFileSync(prog,args,{cwd,env,encoding:"utf8",timeout:240000,maxBuffer:2**21});
for(const [file,dir,role] of [["copy",copyDir,"node"],["views",viewDir,"node"],["runtime",viewDir,"runtime"],["c",viewDir,"c"]]){
    const path=join(stage,file+".tgz");
    copyFileSync(join(dir,role+".tgz"),path);
    if(file==="copy") for(const host of platforms) dictionary.admitArchive(base,path,host,route);
    else live.admitArchive(release,role,path);
    archives[file]=digest(read(path));
}
write(join(stage,"package.json"),'{"type":"module","private":true}');
const flags=["install","--offline","--ignore-scripts","--no-audit","--no-fund","--no-package-lock","--cache",join(stage,"cache")];
run("npm",[...flags,"./copy.tgz"],stage);
for(const host of platforms) dictionary.admitInstalled(base,join(stage,"node_modules/@vo/probe"),host,route);
const legacy='import * as p from "@vo/probe"; if("createViews" in p || p.tree({kind:"leaf",n:42n}).n!==42n) throw Error("copy API drift")';
run("node",["--input-type=module","-e",legacy],stage);
run("npm",[...flags,"./runtime.tgz","./views.tgz"],stage);
run("tar",["--no-same-owner","-xzf","c.tgz"],stage);
rmSync(join(stage,"cache"),{recursive:true,force:true});
for(const file of Object.keys(archives))rmSync(join(stage,file+".tgz"));
renameSync(stage,root);
const at=p=>join(root,p);
const roots={node:at("node_modules/@vo/live-probe"),runtime:at("node_modules/@vo/live-runtime"),c:at("package")};
function verify(){
    for(const host of platforms) dictionary.admitInstalled(base,at("node_modules/@vo/probe"),host,route);
    live.admitInstalled(trusted,roots);
}
verify();
const foreign=live.policy(route==="ordinary"?"reviewed":"ordinary");
assert.throws(()=>live.admitInstalled(foreign,roots),/inventory/);
const checks=[];
for(const path of [at("node_modules/@vo/probe/index.mjs"),join(roots.node,"session"),join(roots.runtime,"runtime.mjs"),join(roots.node,"index.d.mts")]){
    const saved=read(path);
    try {
        const changed=Buffer.from(saved);
        changed[changed.length-1]^=1;
        write(path,changed);
        assert.throws(verify);
        checks.push(path.slice(root.length+1));
    } finally { write(path,saved); }
}
verify();
run("node",["--input-type=module","-e",legacy]);
const sources={},typed=[],expected={},stages={copies:"m4",dictionaries:"m5",views:"m6/live"};
for(const [name,source] of Object.entries(stages)){
    const record=JSON.parse(read(join(here,"../..",source,"evidence",route,"results.json")));
    expected[name]=Object.fromEntries(record.results.map(row=>[row.host,row]));
    for (const ext of ["mjs","mts"]){
        const file=name+"."+ext;
        copyFileSync(join(here,"../..",source,"consumer."+ext),at(file));
        sources[file]=digest(read(at(file)));
        if(ext==="mts")typed.push(file);
    }
}
for(const file of ["measure.mts","client.mjs"]){
    copyFileSync(join(here,file),at(file));
    sources[file]=digest(read(at(file)));
}
typed.push("measure.mts");
mkdirSync(at("types"));
const opts=["--strict","--skipLibCheck","false","--target","ES2022","--module","NodeNext","--moduleResolution","NodeNext","--lib","ES2022,DOM","--typeRoots","types"];
run("node",[realpathSync(tsc),...opts,"--outDir","compiled",...typed]);
const expectedErrors=typed.map(file=>(read(at(file),"utf8").match(/^\s*\/\/\s*@ts-expect-error/gm)||[]).length);
const install={route,node:process.version,nodeHash:digest(read(process.execPath)),tsc:digest(read(realpathSync(tsc))),
    npm:run("npm",["--version"]).trim(),archive:archives,copy:base.archives.node.sha256,views:release.id,checks,sources,expectedErrors};
const observed=[],times=[];
for(const host of ["js","ts"]) for(const order of ["copy-first","view-first"]){
    const results=run(process.execPath,["--expose-gc","client.mjs",host,order]).trim().split("\n").map(row=>JSON.parse(row));
    assert.equal(results.length,4);
    const timing=results.pop();
    const suites={};
    for(const [i,name] of Object.keys(stages).entries()){
        assert.deepEqual(results[i],expected[name][host]);
        suites[name]=results[i];
    }
    observed.push({host,order,suites,final:timing.final,faults:timing.faults});
    times.push({host,order,...timing});
    console.log(route,host,order,"three suites and teardown passed");
}
verify();
write(join(work,"results.json"),JSON.stringify({install,observed},null,2)+"\n");
write(join(work,"times.json"),JSON.stringify({route,times},null,2)+"\n");
