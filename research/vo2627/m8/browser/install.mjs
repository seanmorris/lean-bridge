/** Offline installation, relocation, strict declarations and public callers. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join,resolve } from "node:path";
import { cases } from "./cases.mjs";

const [route,source,dest,receipt] = process.argv.slice(2);
const from = resolve(source), cwd = resolve(dest), stage=cwd+".stage";
const local=file=>readFileSync(join(import.meta.dirname,file),"utf8");
const sha=b=>createHash("sha256").update(b).digest("hex");
const path=join(from,"probe.tgz"), release=JSON.parse(readFileSync(join(from,"release.json")));
assert.equal(release.route,route);
assert.equal(sha(readFileSync(path)),release.archive);
mkdirSync(stage,{recursive:true});
writeFileSync(join(stage,"package.json"),'{"type":"module","private":true}');
execFileSync("npm",["install","--offline","--ignore-scripts","--no-audit","--no-fund","--no-package-lock","--no-save",path],{
    cwd:stage,env:{...process.env,npm_config_cache:stage+"/cache",npm_config_userconfig:"/dev/null"}});
renameSync(stage,cwd);
const root=join(cwd,"node_modules/@vo/browser-probe");
const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(f=>!f.isDirectory())
    .map(f=>join(f.parentPath,f.name).slice(root.length+1));
assert.deepEqual(files.sort(),Object.keys(release.files).sort());
for (const f of files) assert.equal(sha(readFileSync(join(root,f))),release.files[f],f);
const callers={};
for (const name of ["consumer.mts","page.mjs","worker.mjs","exercise.mjs","assert.mjs","cases.mjs"]) {
    const body=name==="cases.mjs"?cases():local(name);
    writeFileSync(join(cwd,name),body);
    callers[name]=sha(body);
}
writeFileSync(join(cwd,"index.html"),'<!doctype html><meta charset="utf-8"><title>Installed probes</title><main></main><script type="module" src="/page.mjs"></script>');
const tsc=process.env.TSC_JS||"/app/node_modules/typescript/lib/tsc.js";
execFileSync(process.execPath,[tsc,"--target","es2022","--module","nodenext","--strict","--noEmit",
    "--typeRoots","./noTypes","consumer.mts"],{cwd,stdio:"inherit"});
const record={route,archive:release.archive,files:files.length,callers,typescript:sha(readFileSync(tsc)),
    refusals:local("consumer.mts").split("@ts-expect-error").length-1};
writeFileSync(receipt,JSON.stringify(record,null,2)+"\n");
console.log("Installed",route,files.length,"files and checked TypeScript");
