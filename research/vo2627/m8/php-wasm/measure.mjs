/** Start a private PHP-Wasm instance and time the same public tree operations as FFI. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const [pkg,mode,target,guide]=process.argv.slice(2);
assert.ok(["startup","dl"].includes(mode));
const here=import.meta.dirname;
const {PhpNode}=await import(pathToFileURL(join(process.env.PHP_WASM,"PhpNode.mjs")).href);
const files=readdirSync(join(pkg,"lib")).sort();
assert.equal(files.length,4);
const lib=(name,ini)=>({name,url:pathToFileURL(join(pkg,"lib",name)).href,ini});
const hostBefore=process.memoryUsage().rss;
const start=performance.now();
const startup=mode==="startup";
const php=new PhpNode({
    version:"8.4",
    sharedLibs:files.slice(0,startup?4:2).map((name,i)=>lib(name,i>=2)),
    dynamicLibs:startup?[]:files.slice(2).map(name=>lib(name,false))
});
let text="";
php.addEventListener("output",event=>{ for(const part of event.detail)text+=part; });
await php.binary;
const engine=performance.now()-start;
for(const dir of ["/vo","/vo/package","/vo/package/include"])await php.mkdir(dir);
for(const name of readdirSync(join(pkg,"include")))await php.writeFile("/vo/package/include/"+name,readFileSync(join(pkg,"include",name)));
await php.writeFile("/vo/Vo.php",readFileSync(join(here,"client/Vo.php"),"utf8"));
await php.writeFile("/vo/measure.php",readFileSync(join(here,"../php/ffi/measure.php"),"utf8"));
const code=guide?readFileSync(guide,"utf8").split("## PHP View sessions\n")[1].split("```php\n")[1].split("```")[0]:"";
const script=guide?'require "/vo/Vo.php"; $directory="/vo/package";'+code:'$argv=["measure.php","/vo/package","'+mode+'"];require "/vo/measure.php";';
const exit=await php.run("<?php "+script+"\n");
if(exit!==0 || (!guide && !text.trim().startsWith("{")))throw Error(exit+" "+text.slice(0,620));
if(guide)assert.equal(text.trim(),"17");
else{
    const result=JSON.parse(text);
    assert.equal(result.order,mode);
    assert.equal(result.php,"8.4.1");
    writeFileSync(target,JSON.stringify({...result,engine,hostBefore,hostAfter:process.memoryUsage().rss},null,2)+"\n");
}
console.log(mode,guide?"PHP guide returned 17":"verified tree reads and cleanup");
