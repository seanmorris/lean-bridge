/** @file Replay the original wit Fin packages and their installed consumers. */
import {replayFinUploads} from "./lib/replay-fin-uploads.mjs";
import {witDirectSpec,replayWitDirectRoute} from "./lib/candidate-wit-direct-fin-replay.mjs";
await replayFinUploads({args: process.argv.slice(2),host: "wit",spec: witDirectSpec,inspect: replayWitDirectRoute,maxMiB: 256});
