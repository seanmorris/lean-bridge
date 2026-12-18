use aliases_api as api;
fn reject(mut packet: api::PacketView) {
    packet.count = 7u64; // reject: wider integer
    packet.count = "41"; // reject: unrelated type
}
fn main() {}
