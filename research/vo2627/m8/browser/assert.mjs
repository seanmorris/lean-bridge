const same = (a,b) => {
    if (Object.is(a,b)) return true;
    if (!a || !b || typeof a!=="object" || typeof b!=="object" ||
        Object.getPrototypeOf(a)!==Object.getPrototypeOf(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && same(a[k],b[k]));
};
function match(error,pattern) {
    if (!(pattern instanceof RegExp ? pattern.test(error.message) : error instanceof pattern))
        throw error;
}
export const assert = {
    deepEqual(a,b) { if (!same(a,b)) throw new Error("Unexpected result " + String(a) + " vs " + String(b)); },
    throws(fn,pattern) {
        try { fn(); } catch(e) { match(e,pattern); return; }
        throw new Error("Missing refusal for "+pattern);
    },
    async rejects(promise,pattern) {
        try { await promise; } catch(e) { match(e,pattern); return; }
        throw new Error("Missing rejection for "+pattern);
    }
};
