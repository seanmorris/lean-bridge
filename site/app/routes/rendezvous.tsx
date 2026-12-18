/** @file Photo library. */
import PackagePage from "../demos/PackagePage";
const spec = {
	id: "rendezvous"
	, module: "Rendezvous"
	, title: "Photo library"
	, algorithm: "Rendezvous hashing"
	, heading: "Add a drive."
	, em: "What moves?"
	, summary:
		"Reassign 1,024 real pixel-art PNGs across virtual drives. Compare modulo placement with a stable score for every file and drive."
	, names: ["wins", "stable", "remove_only_owner", "add_only_new", "exported_owner"]
	, description:
		"Only files on a removed drive must change owners. Adding a drive can only move files to that drive. These guarantees do not assume balanced loads."
	, work: "1024 keys on five drives"
};
/** Render the interactive workbench on its canonical route. */
export default function Demo()
{
	return <PackagePage spec={spec} />;
}
