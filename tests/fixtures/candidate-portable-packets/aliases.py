import lean_aliases as api


def change(count):
    packet = api.PacketView(count, "a\0🌱", [[1, 2]], None, api.Err("kept"))
    out = api.change_packet(packet)
    assert out is not packet and packet.count == count
    assert out.text == packet.text and out.rows == ((1, 2),) and out.outcome == api.Err("kept")
    return out.count


if __EDGE__:
    values = [change(n) for n in [0, 2**32 - 2, 2**32 - 1]]
    assert values == [1, 4294967295, 0]
    for bad, kind in [(-1, ValueError), (2**32, ValueError), ("41", TypeError)]:
        try:
            change(bad)
        except kind:
            assert change(41) == 42
        else:
            raise AssertionError("accepted invalid aliased packet count")
    print("alias-count:" + ",".join(map(str, values)) + ";recovered:" + str(change(41)))
else:
    values = [change(41), change(7)]
    assert values == [42, 8]
    print("aliases-packet:" + str(len(values)))
