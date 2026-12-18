/** @file Replay both installed PHP-Wasm Fin authoring routes. */
import {replayFinUploads} from "./lib/replay-fin-uploads.mjs";
import {zendDirectSpec,replayZendDirectRoute} from "./lib/candidate-zend-direct-fin-replay.mjs";
await replayFinUploads({args: process.argv.slice(2),host: "zend",spec: zendDirectSpec,inspect: replayZendDirectRoute,maxMiB: 128});
