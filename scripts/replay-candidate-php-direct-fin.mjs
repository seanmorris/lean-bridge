/** @file Replay the original php Fin packages and their installed consumers. */
import {replayFinUploads} from "./lib/replay-fin-uploads.mjs";
import {phpDirectSpec,replayPhpDirectRoute} from "./lib/candidate-php-direct-fin-replay.mjs";
await replayFinUploads({args: process.argv.slice(2),host: "php",spec: phpDirectSpec,inspect: replayPhpDirectRoute,maxMiB: 256});
