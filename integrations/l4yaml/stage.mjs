/** @file Stage the indexed L4YAML pilot or the upstream reference tree. */
import { stage } from "./stage-source.mjs";

const [checkout, destination, mode] = process.argv.slice(2);
stage(checkout, destination, mode);
