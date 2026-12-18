use recursive_api::Envelope;
fn reject(mut packet: Envelope) {
    packet.tree = 0u32; // reject: a number is not a tree
    packet.tree = Vec::new(); // reject: the child list is not the enclosing tree
}
fn main() {}
