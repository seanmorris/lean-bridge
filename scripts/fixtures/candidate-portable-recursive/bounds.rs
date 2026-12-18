use structured_api::{call_recursive, BigUint, Tree};

fn leaf(n: BigUint) -> Tree { Tree::Leaf { value: n } }
fn branch(xs: Vec<Tree>) -> Tree { Tree::Branch { children: xs } }
fn children(t: &Tree) -> &[Tree] { match t { Tree::Branch { children } => children, _ => panic!("expected branch") } }
fn value(t: &Tree) -> &BigUint { match t { Tree::Leaf { value } => value, _ => panic!("expected leaf") } }

fn main() {
    for n in [BigUint::from(0u8), (BigUint::from(1u8) << 130usize) + 7u8] {
        let input = branch(vec![leaf(n.clone())]);
        let mut seen = vec![];
        let out = call_recursive(&input, |t| {
            let v = value(&children(&t)[0]).clone();
            seen.push(v.clone());
            Ok(branch(vec![t, leaf(v + 1u8)]))
        }).unwrap();
        assert_eq!(seen, [n]);
        println!("{},{},{}", seen[0], value(&children(&children(&out)[0])[0]), value(&children(&out)[1]));
    }
}
