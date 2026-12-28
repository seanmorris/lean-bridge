/** @file Stage the bounded stream demo with the pilot's pinned source and browser adaptations. */
import { stage } from "../../integrations/l4yaml/stage-source.mjs";

const [checkout, destination, mode] = process.argv.slice(2);
if(mode && mode !== "--native") throw new TypeError("Use --native for comparison");
stage(checkout, destination, mode ? undefined : "--web", import.meta.dirname);
