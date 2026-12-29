/** @file Dedicated browser worker for the installed YAML companion. */
import { listenForYamlViews } from "./worker-service.mjs";
listenForYamlViews(globalThis);
