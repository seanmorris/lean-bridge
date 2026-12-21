/** @file Static text for the walkthrough, separate from browser verification. */
import { createContext } from "react";
import type { PackageFacts } from "./PackageUsage";

/** Only the proof displayed initially needs to survive hydration. */
interface DemoSources {
	facts: PackageFacts;
	files: Record<string, string>;
	standaloneProof?: boolean;
}

export const StaticSources = createContext<DemoSources | undefined>(undefined);
