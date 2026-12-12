/** @file Compile and run the unchanged public caller against a prebuilt SDK, before and after moving it. */
import {readFile} from "node:fs/promises";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
const [row,archive,caller]=await Promise.all(["row.json","sdk.tar.gz","caller"].map(file=>readFile(file)));
process.stdout.write(JSON.stringify(await callbackSdkMove(JSON.parse(row),archive,caller)));
