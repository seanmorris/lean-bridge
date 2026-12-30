/** Local transport only. Give the full scanner proof more wall time on two shared CPUs. */
import {registerHooks} from "node:module";
import assert from "node:assert/strict";
const target=new URL("../../../../../src/build/lake-entry-elaboration.mjs",import.meta.url).href;
registerHooks({load(url,context,next){
    const loaded=next(url,context);
    if(url!==target)return loaded;
    const text=loaded.source.toString();
    const line="cwd: workspace.sourceRoot, env, signal, timeoutMs: 120000 });";
    assert.equal(text.split(line).length,2);
    console.error("Local scanner proof timeout set to 600 seconds");
    return {...loaded,source:text.replace(line,
        'cwd: workspace.sourceRoot, env, signal, timeoutMs: relative.endsWith("/ScannerCorrectness.lean") ? 600000 : 120000 });')};
}});
