/** @file Dedicated Node worker for the installed YAML companion. */
import { parentPort } from "node:worker_threads";
import { listenForYamlViews } from "./worker-service.mjs";
listenForYamlViews(parentPort);
