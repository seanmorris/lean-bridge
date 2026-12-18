/** @file Rendezvous hashing with the installed package. */
import * as api from "@lean-gallery/rendezvous";

const library = api.library([17, 41, 98]);
try
{
	console.log(api.place({ library, first: 1, others: [2, 3] }));
} finally
{
	library.dispose();
}
