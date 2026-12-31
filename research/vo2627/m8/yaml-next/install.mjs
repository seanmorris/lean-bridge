/** Install into a temporary, relocated client. No project source or upstream checkout is installed. */
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync,copyFileSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import assert from "node:assert/strict";
import {root,tests} from "./cases.mjs";

const [location,copy,views]=process.argv.slice(2).map(p=>resolve(p));
const tmp=location+".stage";
const digest=file=>createHash("sha256").update(readFileSync(file)).digest("hex");
const archive=(dir,prefix)=>{
    const files=readdirSync(dir).filter(n=>n.endsWith(".tgz")&&n.startsWith(prefix));
    assert.equal(files.length,1);
    return join(dir,files[0]);
};
const packages=[archive(copy,"@lean-bridge-yaml-0"),archive(views,"@lean-bridge-yaml-views-"),archive(copy,"lean-bridge-runtime-")];
assert.equal(digest(packages[2]),digest(archive(views,"lean-bridge-runtime-")));
mkdirSync(tmp);
writeFileSync(join(tmp,"package.json"),JSON.stringify({private:true,type:"module"}));
execFileSync("npm",["install","--offline","--ignore-scripts","--no-audit","--no-fund","--no-save","--no-package-lock",...packages],{
    cwd:tmp,env:{...process.env,npm_config_cache:location+".cache",npm_config_userconfig:"/dev/null"}
});
renameSync(tmp,location);
const here=import.meta.dirname;
const sources=["demos/shared/view-scope.mjs","demos/lean-yaml/oracle-results.mjs",
    ...["api","read-cache","async","installed","async-installed","worker","worker-node","worker-service"].map(n=>"demos/lean-yaml/views/"+n+".mjs")];
const record={packages:packages.map(digest),callers:{}};
for(const f of [...sources,"client.mjs"]){
    const target=join(location,f);
    mkdirSync(dirname(target),{recursive:true});
    copyFileSync(join(f==="client.mjs"?here:root,f),target);
    record.callers[f]=digest(target);
}
writeFileSync(join(location,"index.html"),'<!doctype html><meta charset="utf-8"><title>YAML tests</title><script type="module" src="./client.mjs"></script>');
writeFileSync(join(location,"tests.json"),JSON.stringify(tests));
writeFileSync(location+".json",JSON.stringify(record,null,2)+"\n");
console.log(record.packages);
