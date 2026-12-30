// Compile beside the fresh package observations. Only the copied values of
// generic records may be passed between structurally equivalent APIs.
import * as ordinary from './ordinary/npm/index.js'
import * as reviewed from './reviewed/npm/index.js'
const fromReview: typeof ordinary = reviewed
const fromProject: typeof reviewed = ordinary
const left: ordinary.NatBox = fromReview.bump({value:1n, count:2n})
const right: reviewed.NatBox = fromProject.bump(left)
fromReview.total([left, right])

import * as legacy from './ticket/ordinary/index.js'
import * as checked from './ticket/ordinary/checked.js'
import * as reviewedLegacy from './ticket/reviewed/index.js'
import * as reviewedChecked from './ticket/reviewed/checked.js'
type EqualKeys<A,B> = [keyof A, keyof B] extends [keyof B, keyof A] ? true : false
const matchingExports: EqualKeys<typeof legacy,typeof reviewedLegacy> = true
const matchingChecks: EqualKeys<typeof checked,typeof reviewedChecked> = true
// @ts-expect-error A lifetime token from an independent package cannot authorize reuse.
const wrongOwner: reviewedLegacy.LeanValue<bigint> = {} as legacy.LeanValue<bigint>
