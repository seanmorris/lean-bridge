#include "callables.hpp"
#include <cstdio>
#include <cstdlib>
#include <variant>

namespace api = lean_bridge::callables;
int main()
{
    int seen = 0, marker = 0;
    auto observe = [&](std::monostate actual) {
        if (actual != std::monostate{}) std::abort();
        ++seen;
    };
    api::call_unit({}, observe);
    api::twice_unit({}, observe);
    if (seen != 3) return 1;
    try {
        api::twice_unit({}, [&](std::monostate value) { observe(value); throw &marker; });
        return 2;
    } catch (int *actual) { if (actual != &marker || seen != 4) return 3; }
    api::call_unit({}, observe);
    if (seen != 5) return 4;
    std::puts("cpp: std::monostate x5; same exception; recovered");
}
