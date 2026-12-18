from dataclasses import fields
from lean_nestedcheckedrecords import produce_array

for n in [0, (1 << 130) + 7]:
    packets = produce_array(n)
    assert len(packets) == 2
    assert all([f.name for f in fields(p)] == ["digit", "word"] for p in packets)
    print(n, packets[0].digit, packets[0].word, packets[1].digit, packets[1].word, sep=",")
