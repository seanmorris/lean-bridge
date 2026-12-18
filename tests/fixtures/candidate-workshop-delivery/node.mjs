/** @file Run the JavaScript task client and close its pthread runtime. */
import {closeTaskRuntime} from "@lean-bridge/runtime";
import {run} from "./client.mjs";
try
{console.log(JSON.stringify(await run()));} finally
{await closeTaskRuntime();}
