import {open, type Tree, type TreeView, type Session} from "@vo/browser-probe";
export async function first(tree: Tree) {
    const {copies, views}=await open();
    const copy: Tree=copies.tree(tree);
    const root=await views.tree(copy);
    try {
        const child=await root.child(0);
        return await child?.snapshot();
    } finally { await root.close(); await views.close(); }
}
async function invalid(s: Session, v: TreeView) {
    const {copies}=await open();
    // @ts-expect-error Numeric keys are not strings.
    copies.hashTrees({pairs:[[2,{kind:"leaf",n:3n}]]});
    // @ts-expect-error Nat is a bigint.
    copies.tree({kind:"leaf",n:2});
    // @ts-expect-error A raw sequence cannot be searched.
    (await s.entries({pairs:[]})).lookup("a");
    // @ts-expect-error A ticket cannot be used directly.
    (await v.transfer()).snapshot();
    // @ts-expect-error A live handle cannot replace a checked record.
    await s.checked(v);
    // @ts-expect-error HashMap and raw entries have different sites.
    const raw: Awaited<ReturnType<Session["entries"]>>=await s.hashTrees({pairs:[]});
    // @ts-expect-error A live View cannot be passed as copied storage.
    copies.tree(v);
    void raw;
}
void invalid;
