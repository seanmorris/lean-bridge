/**
 * A status line for workbench actions. It says what the last action did. When an action replaced the
 * reader's own work, such as loading an example over an edited graph, it also offers Undo. Undo restores
 * the state from before the first replacement in a row, and goes away at the reader's next edit by hand.
 *
 * @file
 */

/**
 * Create the line and insert it into the page. The result has `replaced(message, snapshot)`, `say(message)`,
 * `edited()`, `canUndo()`, and `element`.
 *
 * @param anchor Element the line is placed relative to.
 * @param options Placement, restore, and lifetime hooks.
 * @param options.position Position for `insertAdjacentElement`; `beforeend` by default.
 * @param options.restore Puts a snapshot back and redraws. Receives the value passed to `replaced`.
 * @param options.restored Message shown after Undo.
 * @param options.listen Event registration, such as a workbench scope's `listen`.
 * @param options.onDispose Registers cleanup, such as a workbench scope's `onDispose`.
 * @param options.text A status element the demo already has. Messages go there, Undo is placed right after it,
 * and the demo may keep writing its own messages to it.
 */
export function createUndoLine(anchor, {
	position = "beforeend"
	, restore
	, restored = "Restored the previous state."
	, listen = (target, type, callback) => target.addEventListener(type, callback)
	, onDispose
	, text: existing = null
} = {}) {
	const page = anchor.ownerDocument;
	const button = page.createElement("button");
	button.type = "button";
	button.className = "undo-line-button secondary";
	button.textContent = "Undo";
	button.hidden = true;
	let line = null;
	let text = existing;
	if(existing)
	{
		button.classList.add("undo-line-inline");
		existing.insertAdjacentElement("afterend", button);
	}
	else
	{
		line = page.createElement("div");
		line.className = "undo-line is-empty";
		text = page.createElement("p");
		text.className = "undo-line-text";
		text.setAttribute("role", "status");
		text.setAttribute("aria-live", "polite");
		line.append(text, button);
		anchor.insertAdjacentElement(position, line);
	}
	onDispose?.(() => (line ?? button).remove());

	let pending = null;
	const show = message => {
		text.textContent = message;
		line?.classList.toggle("is-empty", !message && !pending);
		button.hidden = !pending;
	};
	listen(button, "click", () => {
		if(!pending) return;
		const snapshot = pending.snapshot;
		pending = null;
		restore(snapshot);
		show(restored);
	});

	/**
	 * Record an action that replaced the reader's work.
	 *
	 * @param message What the action did.
	 * @param snapshot State from just before the action. Ignored while an earlier replacement can still be undone.
	 */
	const replaced = (message, snapshot) => {
		pending ??= { snapshot };
		show(message);
	};
	/**
	 * Say what happened without offering Undo. A pending Undo stays.
	 *
	 * @param message Text, or an empty string to clear the line.
	 */
	const say = message => show(message);
	/** The reader edited by hand: drop the pending Undo and the last message. */
	const edited = () => {
		if(!pending && (existing || !text.textContent)) return;
		pending = null;
		if(existing) button.hidden = true;
		else show("");
	};
	/** Whether Undo is on offer. */
	const canUndo = () => Boolean(pending);
	return Object.freeze({ element: line ?? button, replaced, say, edited, canUndo });
}
