# Lean standard library objects for the 32-bit PHP-Wasm experiment

**VO #2642 · 30 December 2026 · Build prerequisite**

The [generic fixture](../../m2/Portable.lean) imports `Std.Data.HashMap.Basic`. Its compiled module calls `initialize_Std_Data_HashMap_Basic`. The Lean 4.37.1 PHP-Wasm target supplies `Init` and the Lean runtime. Linking this fixture also needs the standard library initializer and its dependencies.

[build.py](build.py) follows the compiler's imports from that module. All eight Lean sources matched the corresponding PHP-Wasm target sources byte for byte. Lean 4.37.1 generated eight C files. Clang from the Emscripten 3.1.68 toolchain compiled them as position-independent wasm32 objects. Two independent runs gave the same C, object and combined relocatable object bytes. [The record](evidence.json) identifies the files, compiler, headers, tools, archives and symbols.

| Symbol check on `std.o` | Result |
| --- | ---: |
| Defined public Std module initializers | 8 |
| Unresolved Std symbols | 0 |
| Imports available in the target's `libInit.a` | 58 |
| Further imports available in `libleanrt.a` | 27 |
| Remaining platform imports | 4 |

The four remaining imports are `malloc`, `__indirect_function_table`, `__memory_base` and `__table_base`. Archive symbol inventories establish that the target contains definitions. The runtime side module still has to make them accessible to its caller. PHP-Wasm needs an installed Zend extension, actual calls on both routes and separate startup and lazy-loading tests. All six PHP-Wasm entries remain open.

## Rebuild

Run `sha256sum -c SHA256SUMS` and `python3 build.py check` to check the saved evidence. For an independent rebuild set the following environment variables.

| Variable | Value |
| --- | --- |
| `LEAN_ROOT` | Lean 4.37.1 distribution containing `bin/lean` and `src/lean` |
| `WASM_TARGET` | Matching browser PHP-Wasm 3.1.68 target containing `source/src` and `cmake/lib/lean` |
| `EM_UPSTREAM` | Pinned PHP-Wasm emsdk directory containing `bin/clang` and `emscripten/cache/sysroot` |

Run `nice -n 15 python3 build.py build /path/to/new-output`. The build compares a fresh report with the recorded bytes. Pass all eight `obj/Std.*.o` files or the single combined `std.o` to the downstream linker. Use one form to avoid duplicate definitions.
