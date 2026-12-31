/** @file Typed access to owned and borrowed YAML Views. */
import type api from "@lean-bridge/yaml-views";
import type { YamlType } from "@lean-bridge/yaml-views";

declare const live: unique symbol;

/** Borrowed from a result or independently retained owner. */
export interface YamlView {
	readonly [live]: true;
	readonly kind: Exclude<YamlType["kind"], "float"> | "finite" | "nan" | "positiveInfinity" | "negativeInfinity";
	readonly size: number;
	at(index: number): YamlView | undefined;
	keyAt(index: number): YamlView | undefined;
	get(key: string): YamlView | undefined;
	entries(): IterableIterator<readonly [number | YamlView, YamlView]>;
	snapshot(): YamlType;
	retain(): OwnedYamlView;
	withKey(key: string, value: YamlView): OwnedYamlView;
	withIndex(index: number, value: YamlView): OwnedYamlView;
}

export interface OwnedYamlView extends YamlView {
	dispose(): boolean;
}

export interface YamlResultView {
	unwrap(): YamlView;
	dispose(): boolean;
}

export function yamlViews(bindings: typeof api): Readonly<{ parse(input: string): YamlResultView }>;
