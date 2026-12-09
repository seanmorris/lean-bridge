import lean_native_fin as api

wide = 1 << 70
for i in range(10):
    if api.mirror(i) != 9 - i:
        raise ValueError(i)
print("direct-fin:", api.only(0), api.wrap(14), api.succ_huge(wide - 1), api.label(11, 3, "slot"))
