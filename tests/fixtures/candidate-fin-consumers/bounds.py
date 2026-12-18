"""An installed application's callback sees each digit; Lean returns a bounded digit."""
import lean_reviewedcallbacks as api

scale, count = api.scaler(3), api.counter(8)
try:
    assert [scale(i) for i in range(10)] == list(range(0, 30, 3))
    for i in [10, 2**200]:
        try:
            scale(i)
        except api.LeanBridgeError:
            pass
        else:
            raise AssertionError(f"accepted {i} as Fin 10")
        assert scale(9) == 27
    assert [count(i) for i in [0, 1, 2, 10, 2**200]] == [8, 9, 0, 8, 4]
    tiles = api.tiles(None)
    try:
        for i in range(5):
            assert tiles([api.Tile(i, 2)]) == 100*i+2
        try:
            tiles([api.Tile(5, 2)])
        except api.LeanBridgeError:
            pass
        else:
            raise AssertionError("accepted 5 as Tile.digit")
        assert tiles([api.Tile(4, 2)]) == 402
    finally:
        tiles.close()
    visited = []
    def remember(i):
        visited.append(i)
        return i
    assert api.visit(remember) == 10 and visited == [0, 1, 2, 3, 4]
finally:
    count.close()
    scale.close()
print("fin-bounds:10:2:2:8,9,0,8,4:0,1,2,3,4")
