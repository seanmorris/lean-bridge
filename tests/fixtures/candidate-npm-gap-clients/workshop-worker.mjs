/** @file Run the asynchronous iterator and close the worker's private task runtime. */
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {exercise} from "./calls.mjs";
try
{const value=await exercise(true);await closeTaskRuntime();globalThis.postMessage({value});}
catch(e)
{globalThis.postMessage({error: String(e?.stack??e)});}
