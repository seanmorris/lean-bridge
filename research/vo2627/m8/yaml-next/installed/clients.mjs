/** Relocate each install before allowing the test process to import the package. */
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {resolve,join,basename} from "node:path";
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,renameSync,readdirSync,rmSync} from "node:fs";
import {root} from "../cases.mjs";
import {indexed,all} from "./samples.mjs";

const [where,kind,packages,views]=process.argv.slice(2);
const here=import.meta.dirname, dir=resolve(where), stage=dir+".stage";
const sha=path=>createHash("sha256").update(readFileSync(path)).digest("hex");
const pkg=resolve(packages);
const log=(body,file)=>writeFileSync(file,JSON.stringify(body)+"\n");
const run=(tool,args,input)=>execFileSync(tool,args,{cwd:dir,input,encoding:"utf8",maxBuffer:64*1024*1024,
    env:{PATH:process.env.PATH,TMPDIR:process.env.TMPDIR||"/var/tmp",HOME:dir}});
const node=(file,...args)=>execFileSync(process.execPath,[join(here,file),...args],{stdio:"inherit"});
if(kind==="typed"){
    node("../install.mjs",dir,pkg,resolve(views));
    log(all,join(dir,"tests.json"));
    run(process.execPath,["--input-type=module","-e",`
        import {exercise} from './client.mjs';
        import {readFileSync,writeFileSync} from 'node:fs';
        const result=exercise(JSON.parse(readFileSync('tests.json')));
        writeFileSync(process.cwd()+"-node.json", JSON.stringify(result)+"\\n");
    `]);
    for(const file of ["installed","async-installed"])
        console.log(run(process.execPath,["demos/lean-yaml/views/"+file+".mjs"]).trim());
    node("../limits.mjs",dir);
}else{
    assert.ok(["indexed","python"].includes(kind));
    const python=kind==="python";
    const interpreter=process.env.PYTHON||"python3";
    const files=readdirSync(pkg).filter(n=>n.endsWith(python?".whl":".tgz")).sort().map(n=>join(pkg,n));
    assert.equal(files.length,python?1:2);
    const record={packages:files.map(sha),callers:{}};
    const put=(from,name)=>{
        copyFileSync(from,join(dir,name));
        record.callers[name]=sha(from);
    };
    mkdirSync(stage);
    if(python){
        execFileSync(interpreter,["-m","pip","--isolated","install","--disable-pip-version-check","--no-index",
            "--no-cache-dir","--no-compile","--no-deps","--target",stage,...files],{cwd:stage,stdio:"inherit"});
        renameSync(stage,dir);
        const notice=sha(join(pkg,"LICENSE"));
        assert.equal(sha(join(dir,"yaml_pilot-0.1.0.dist-info/licenses/source-notices",notice+".txt")),notice);
        record.license=notice;
        put(join(root,"integrations/l4yaml/consumer.py"),"consumer.py");
        const call=inputs=>JSON.parse(run(interpreter,["-E","-S","consumer.py"],JSON.stringify(inputs)));
        const rows=call(indexed);
        const more=call(rows.filter(([tag])=>tag==="ok").map(r=>r[1]));
        let next=0;
        for(const row of rows){
            const [tag,text]=row;
            if(tag==="error")row.push("");
            else{
                const [status,value]=more[next++];
                row.push(status!=="ok"?"rejected":value===text?"stable":"changed");
            }
        }
        assert.equal(next,more.length);
        log(rows,dir+"-node.json");
        record.python=run(interpreter,["-V"]).trim();
        record.libc=run(interpreter,["-E","-S","-c",'import os;print(os.confstr("CS_GNU_LIBC_VERSION"))']).trim();
    }else{
        log({private:true,type:"module"},join(stage,"package.json"));
        execFileSync("npm",["install","--offline","--no-audit","--no-fund","--ignore-scripts","--no-save","--no-package-lock",...files],
            {cwd:stage,env:{...process.env,npm_config_cache:dir+".cache",npm_config_userconfig:"/dev/null"}});
        renameSync(stage,dir);
        put(join(here,"pilot.mjs"),"pilot.mjs");
        log(indexed,join(dir,"tests.json"));
        const rows=JSON.parse(run(process.execPath,["--input-type=module","-e",`
            import {checkPilot} from './pilot.mjs';
            import {readFileSync} from 'node:fs';
            console.log(JSON.stringify(checkPilot(JSON.parse(readFileSync('tests.json')))));
        `]));
        log(rows,dir+"-node.json");
        writeFileSync(join(dir,"index.html"),'<!doctype html><meta charset="utf-8"><title>Installed pilot</title><script type="module" src="./pilot.mjs"></script>');
    }
    log(record,dir+".json");
    // Wheels include a private copy of Lean. The isolated comparison is complete.
    if(python)rmSync(dir,{recursive:true});
}
console.log(basename(dir),kind,"checked",kind==="typed"?all.length:indexed.length,"inputs");
