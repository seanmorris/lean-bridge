/** @file Retain the uploaded portable Fin packages for independent verification. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readHostedPortableFinUploads} from "./lib/repaired-portable-fin-uploads.mjs";
const [out,...rest]=process.argv.slice(2);assert.ok(out&&!rest.length,"Expected NEW_OUTPUT_FILE");
const raw=canonicalJson(readHostedPortableFinUploads());await writeFile(out,raw,{flag: "wx"});console.log(sha256(raw));
