/** @file Independent installed programs exercising UInt32's edges, in addition to the original 1,005 checks. */
export const languageProofBounds={
	python: "from lean_directprooferasure import keep\nprint(','.join(str(keep(v)) for v in [0, 2147483647, 4294967295]))\n"
	, ruby: 'require "lean_bridge/directprooferasure"\nputs [0, 2147483647, 4294967295].map { |v| LeanBridge::Directprooferasure.keep(v) }.join(",")\n'
	, rust: 'fn main(){for v in [0u32,2147483647,u32::MAX]{assert_eq!(directprooferasure::keep(v).unwrap(),v);}println!("0,2147483647,4294967295");}\n'
};
