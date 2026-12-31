/** @file Dedicated worker access to borrowed and retained YAML values. */
import type { YamlView } from "./api.mjs";

declare const workerView: unique symbol;

export interface CallOptions {
	/** Aborting an in-flight call retires this dedicated worker and all its Views. */
	signal?: AbortSignal;
}

export interface AsyncYamlView {
	readonly [workerView]: true;
	kind(options?: CallOptions): Promise<YamlView["kind"]>;
	size(options?: CallOptions): Promise<number>;
	at(index: number, options?: CallOptions): Promise<AsyncYamlView | undefined>;
	keyAt(index: number, options?: CallOptions): Promise<AsyncYamlView | undefined>;
	get(key: string, options?: CallOptions): Promise<AsyncYamlView | undefined>;
	entries(options?: CallOptions): AsyncIterableIterator<readonly [number | AsyncYamlView, AsyncYamlView]>;
	snapshot(options?: CallOptions): Promise<ReturnType<YamlView["snapshot"]>>;
	retain(options?: CallOptions): Promise<OwnedAsyncYamlView>;
	withKey(key: string, value: AsyncYamlView, options?: CallOptions): Promise<OwnedAsyncYamlView>;
	withIndex(index: number, value: AsyncYamlView, options?: CallOptions): Promise<OwnedAsyncYamlView>;
}

export interface OwnedAsyncYamlView extends AsyncYamlView {
	dispose(): Promise<boolean>;
}

export interface YamlWorker {
	parse(input: string, options?: CallOptions): Promise<OwnedAsyncYamlView>;
	close(): Promise<boolean>;
}

export function connectYamlViews(worker: Worker | import("node:worker_threads").Worker, options?: { timeoutMs?: number }): YamlWorker;
