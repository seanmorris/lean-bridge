"""Run each unmodified application under its original ownership observer in a fresh interpreter."""
import subprocess
import sys

observer = (
    "import runpy,sys; import lean_tariff_quotes as api; from lean_tariff_quotes import _assets; "
    "runpy.run_path('observer.py')['observe'](sys.argv[1],api._OwnedNative._runtime,_assets._LIBRARY)"
)
for client in ("application.py", "tickets.py"):
    subprocess.run([sys.executable, "-I", "-B", "-c", observer, client], check=True)
