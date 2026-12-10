/** @file Execute the relocated Gauge application using Node's PHP interpreter. */
import {readFile} from "node:fs/promises";
import {PhpNode} from "php-wasm/PhpNode";
import {exercise} from "./installed.mjs";
const result=await exercise(PhpNode,process.argv[2],await readFile("gauge.php","utf8"),JSON.parse(await readFile("vendor-files.json")),name=>readFile(name));
console.log(JSON.stringify(result));
