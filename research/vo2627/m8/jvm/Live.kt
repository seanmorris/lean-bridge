package org.leanbridge.probe

object Live {
    fun open(): Views<org.leanbridge.probe.kotlin.CheckedNat, org.leanbridge.probe.kotlin.Tree, org.leanbridge.probe.kotlin.TreeEntries, org.leanbridge.probe.kotlin.NestedTree> =
        Views(_KotlinGraphTypes.CATALOG)
}
