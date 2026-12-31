use vo_graph::*;
use std::time::Instant;
fn field(tree: &Tree) -> u32 {
    let Tree::Leaf { n } = tree else { panic!() };
    u32::try_from(n).unwrap()
}
fn main() {
    let seed:usize=std::env::args().nth(1).unwrap().parse().unwrap();
    let tree = Tree::Children { xs:(1..=128u32).map(|i|Tree::Leaf{n:i.into()}).collect() };
    let start = Instant::now();
    let s=Session::open().unwrap();
    println!("open {}",start.elapsed().as_nanos());
    let sample = |mode:usize| -> u32 {
        let range=if mode<3 {63..64} else {0..128};
        let read=|copy:Tree| {
            let Tree::Children{xs}=copy else {panic!()};
            assert_eq!(xs.len(),128);
            range.clone().map(|j|field(&xs[j])).sum::<u32>()
        };
        if mode%3==0 {read(s.tree(&tree).unwrap())}
        else {
            let root=s.view_tree(&tree).unwrap();
            if mode%3==1 {
                range.map(|j|field(&root.child(j as u32).unwrap().snapshot_tree().unwrap())).sum()
            } else { read(root.snapshot_tree().unwrap()) }
        }
    };
    for batch in 0..16 {
        for step in 0..6 {
            let mode=(step+batch+seed)%6;
            let start=Instant::now();
            let observed:u32=(0..8).map(|_|sample(mode)).sum();
            let elapsed=start.elapsed().as_nanos();
            assert_eq!(observed,if mode>=3 {8256*8} else {64*8});
            assert_eq!(s.counts(),(0,0,0));
            println!("{batch} {mode} {elapsed} {observed}");
        }
    }
}
