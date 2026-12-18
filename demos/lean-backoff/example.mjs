/** @file Exponential backoff with jitter with the installed package. */
import * as api from "@lean-gallery/backoff";

console.log(api.ceiling_ms(2, 64, 3));
console.log(api.delay(2, 64, 3, 12345));
