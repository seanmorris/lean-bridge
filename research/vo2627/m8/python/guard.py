"""This experiment owns one native runtime on the initial interpreter thread."""
import os
import sys
import threading
import _xxsubinterpreters as _interpreters

if (sys.implementation.name != "cpython" or sys.version_info[:2] not in ((3, 11), (3, 12))
        or _interpreters.get_current() != _interpreters.get_main()
        or threading.current_thread() is not threading.main_thread()):
    raise ImportError("Use the main thread of the main CPython 3.11 or 3.12 interpreter")
pid = os.getpid()


def current():
    return os.getpid() == pid and threading.current_thread() is threading.main_thread()
