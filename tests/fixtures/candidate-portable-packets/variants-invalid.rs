use variants_api::{Mode,Packet};
fn reject(mut packet: Packet) {
    packet.current = Mode::First; // reject: wrong variant family
    packet.events = vec![Mode::Second]; // reject: wrong list element family
}
fn main() {}
