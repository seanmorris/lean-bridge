/** @file Preserve the original Composer signature installation as a control. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {composerSignatureHistory} from "./lib/repaired-composer-signature-builds.mjs";
import {readStockComposerSignatureControl} from "./lib/repaired-composer-signature-inventory.mjs";
const [suite,src,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const raw=await readFile(src);readStockComposerSignatureControl(suite,await composerSignatureHistory(),raw);await writeFile(dest,raw,{flag: "wx"});
