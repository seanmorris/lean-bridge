/** @file A dedicated worker has its own guest heap; its terminal diagnostic must not be observed in the parent. */
import {exercise} from "./calls.mjs";
globalThis.postMessage(exercise(true));
