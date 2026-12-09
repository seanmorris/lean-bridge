use recursive_api::{self as api, Envelope, Tree};

fn branch(children: Vec<Tree>) -> Tree { Tree::Branch { children } }
fn wrap(tree: Tree) -> Envelope {
    Envelope { tree, alternatives: vec![], fallback: None, outcome: Box::new(Err("field probe".into())), marker: None }
}
fn chain(n: usize) -> Tree {
    (0..n).fold(branch(vec![]), |child, _| branch(vec![child]))
}
fn main() -> Result<(), api::Error> {
    if __EDGE__ {
        assert_eq!(api::envelope(&wrap(chain(12)))?.tree, chain(12));
        assert_eq!(api::envelope(&wrap(chain(140))), Err(api::Error::Limit));
        assert_eq!(api::envelope(&wrap(chain(0)))?.tree, chain(0));
        println!("envelope-tree:0,12;recovered:0");
    } else {
        let mut original = wrap(chain(1));
        let result = api::envelope(&original)?;
        original.tree = chain(0);
        assert_eq!(result.tree, chain(1));
        assert_eq!(original.tree, chain(0));
        println!("recursive-packet:2");
    }
    Ok(())
}
