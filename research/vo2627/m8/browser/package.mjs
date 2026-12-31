/** Assemble an offline ESM package and declarations for one browser route. */
import assert from "node:assert/strict";
import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { declarations } from "../../m6/live/surface.mjs";

const [work,out] = process.argv.slice(2);
const root = join(work,"package");
const read = (dir,file) => readFileSync(join(dir,file),"utf8");
const local = file => read(import.meta.dirname,file);
const get = file => read(work,file);
const sha = data => createHash("sha256").update(data).digest("hex");
const record = {};
const put = (name,content) => {
    record[name] = sha(content);
    writeFileSync(join(root,name),content);
};
mkdirSync(join(root,"internal"),{recursive:true});
mkdirSync(out,{recursive:true});
const model=JSON.parse(get("model.json"));
const {methods,route}=model.metadata;
const wasm=readFileSync(join(work,"module.wasm"));
const pkg={name:"@vo/browser-probe",version:"0.1.0",private:true,type:"module",
    exports:{".":{types:"./index.d.ts",import:"./index.mjs"}}};
put("package.json",JSON.stringify(pkg)+"\n");
put("index.mjs",local("runtime.mjs"));
put("internal/module.wasm",wasm);
put("internal/module.mjs",get("module.mjs"));
put("internal/validators.mjs",get("validators.mjs"));
put("internal/model.mjs","export const {metadata,table,id}="+get("model.json")+";\nexport const wasmHash="+JSON.stringify(sha(wasm))+";\n");

// Scope the generated functions to a single instance. Validate descriptor
// inputs without Node's private proxy detection. UTF-8 order follows scalars.
const values=get("index.mjs").replace(/^import .*$/gm,"").replaceAll("export function ","function ")
    .replace("export default Object.freeze","const bindings = Object.freeze");
const dictionary=local("../../m5/host.mjs").replaceAll(/\bnested\b/gu,"nestedProjection").replace(/^import .*$/gm,"")
    .replaceAll("export const ","const ").replaceAll("!types.isProxy(value) && ","")
    .replaceAll(" && !types.isProxy(value)","").replaceAll('check(!types.isProxy(value), "Proxy rejected");',"")
    .replace("Buffer.compare(Buffer.from(a), Buffer.from(b))","compareKeys(a,b)");
assert.doesNotMatch(dictionary,/types\.isProxy|Buffer\./);
const header = `import * as validate from "./validators.mjs";
const {assertTreeEntries,assertNestedTree} = validate;
function compareKeys(a,b) {
    const enc = new TextEncoder();
    const x = enc.encode(a), y = enc.encode(b);
    for(let i=0;i<Math.min(x.length,y.length);i++) if(x[i]!==y[i]) return x[i]-y[i];
    return x.length-y.length;
}
export function createCopies(runtime) {
`;
put("internal/copies.mjs",header+values+dictionary+`
    const copies = Object.freeze({...bindings, default:bindings, dictionary, fromObject,
        hashTrees, entryTrees, nestedTrees, badEntries, badNested});
    return {copies,validateData};
}
`);

const source = local("../../m6/live/runtime.mjs");
const body = source.slice(source.indexOf("const handles = new WeakMap()"))
    .replaceAll("Buffer.alloc(0)","new Uint8Array(0)").replaceAll("Buffer.concat(","join(")
    .replace('Buffer.from(id, "ascii")',"key(id)")
    .replace(/(bytes|data)\.readUInt32LE\(([^)]*)\)/g,(_,b,i)=>"uint("+b+(i?", "+i:"")+")");
assert.doesNotMatch(body,/Buffer\.|readUInt32LE|node:/);
put("internal/views.mjs",`const nil = new Uint8Array(32);
const labels = ["ok","invalid","limit","allocation","rejected","stale","missing","busy"];
export async function connect({io,id,methods,encode,decode,join,word,key,uint}) {
    `+body);
const api = get("index.d.ts").replace("export default bindings;","").replaceAll("export declare function","declare function");
const dict = local("../../m5/host.d.ts.in").replaceAll("export declare function","declare function");
const views = declarations(methods).split("\n").slice(1).filter(line=>!line.includes("function createViews")).join("\n");
const extra = ["dictionary","fromObject","hashTrees","entryTrees","nestedTrees","badEntries","badNested"]
    .map(name=>"readonly "+name+": typeof "+name+";").join("\n  ");
put("index.d.ts",api+dict+views+`
export type Copies = typeof bindings & {
  readonly default: typeof bindings;
  `+extra+`
};
export interface Client {
  readonly route: "`+route+`";
  readonly copies: Copies;
  readonly views: Session;
}
export declare function open(): Promise<Client>;
`);
execFileSync("tar",["--sort=name","--format=ustar","--mtime=@0","--owner=0","--group=0","--numeric-owner",
    "--mode=u+rwX,go+rX,go-w","-czf",join(out,"probe.tgz"),"package"],{cwd:work,env:{...process.env,LC_ALL:"C"}});
const release = {route,build:JSON.parse(get("build.json")),id:model.id,metadata:model.metadata,wasm:sha(wasm),files:record,archive:sha(readFileSync(join(out,"probe.tgz")))};
writeFileSync(join(out,"release.json"),JSON.stringify(release,null,2)+"\n");
console.log(route,release.wasm,release.archive);
