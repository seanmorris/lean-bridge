from lean_intervals import checked, Interval
for wrong in (object.__new__(checked.WidthInput), checked.WidthsInput.create([[Interval(2, 5)]])):
    try:
        checked.WidthInput.call(wrong)
    except TypeError:
        pass
    else:
        raise AssertionError("Invalid snapshot")
