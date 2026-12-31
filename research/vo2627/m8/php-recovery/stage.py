"""Stage an alternative for the named struct arrays in this fixture only."""
from pathlib import Path
import shutil
import sys

base = Path(__file__).resolve().parent
work = Path(sys.argv[1])
shutil.copytree(base.parent / "php/ffi", work / "ffi")
shutil.copy(base.parent / "php/run.php", work)
p = work / "ffi/Vo.php"
source = p.read_text()
before = "$items = $this->make(FFI::arrayType($element, [$count]));"
after = r"""$name = $element->getName();
                    if (!\preg_match('/^struct probe_[A-Za-z0-9_]+_t$/D', $name)) {
                        throw new \LogicException('Expected a named fixture struct');
                    }
                    $items = $this->make($name . '[' . $count . ']');"""
assert source.count(before) == 1
p.write_text(source.replace(before, after))
for file in ("control.php", "probe.php"):
    text = (base / file).read_text()
    (work / file).write_text(text.replace("/../php/ffi/Vo.php", "/ffi/Vo.php"))
