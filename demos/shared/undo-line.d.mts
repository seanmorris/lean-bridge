/**
 * Types for the shared workbench status line with Undo.
 *
 * @file
 */

export interface UndoLine<T = unknown> {
	element: HTMLElement;
	replaced(message: string, snapshot: T): void;
	say(message: string): void;
	edited(): void;
	canUndo(): boolean;
}
export interface UndoLineOptions<T> {
	position?: InsertPosition;
	restore: (snapshot: T) => void;
	restored?: string;
	listen?: (target: EventTarget, type: string, callback: (event: Event) => void) => void;
	onDispose?: (callback: () => void) => void;
	text?: HTMLElement | null;
}
export function createUndoLine<T = unknown>(anchor: Element, options: UndoLineOptions<T>): UndoLine<T>;
