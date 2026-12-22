#include <intervals.hpp>
#include <cassert>
#include <type_traits>

namespace api = lean_bridge::intervals;
namespace checked = api::checked;
using Width = checked::width_input;
using Table = checked::widths_input;
using Issue = checked::Issue;
using Kind = checked::Kind;

static_assert(!std::is_copy_constructible_v<Width>);
static_assert(!std::is_copy_assignable_v<Width>);
static_assert(!std::is_default_constructible_v<Width>);
static_assert(std::is_nothrow_move_constructible_v<Width>);
static_assert(std::is_nothrow_move_assignable_v<Width>);
static_assert(noexcept(Width::try_new(std::declval<const api::Interval&>())));

int main() {
    auto rejected = std::get<Issue>(Width::try_new({10, 3}));
    assert(rejected.kind == Kind::rejected && rejected.code == "interval.reversed");
    assert(rejected.argument == 0 && rejected.path.size() == 1);
    assert(std::get<std::string>(rejected.path[0]) == "hi");
    auto negative = std::get<Issue>(Width::try_new({-1, 2}));
    assert(negative.kind == Kind::conversion && negative.code.empty());
    try { (void)api::width({4, 1}); assert(false); }
    catch (const api::Error& error) { assert(error.status == INTERVALS_STATUS_INVALID_ARGUMENT); }

    auto prior = Width::make({2, 3});
    auto saved = Width::make({1, 5});
    prior = std::move(saved);
    assert(!saved && prior && prior.call() == 4);
    try { (void)saved.call(); assert(false); }
    catch (const std::logic_error&) {}
    try {
        auto clean = Width::make({1, 1});
        assert(clean.call() == 0);
        (void)Width::make({10, 3});
        assert(false);
    } catch (const checked::Failure& error) {
        assert(error.issue.code == rejected.code && error.issue.path == rejected.path);
    }

    std::vector<std::vector<api::Interval>> rows{{{2, 2}}, {{1, 2}, {1, 3}, {3, 2}}};
    auto issue = std::get<Issue>(Table::try_new(rows));
    assert(issue.code == rejected.code && issue.path.size() == 3);
    assert(std::get<size_t>(issue.path[0]) == 1 && std::get<size_t>(issue.path[1]) == 2);
    assert(std::get<std::string>(issue.path[2]) == "hi");
    api::Nat upper = api::Nat(1) << 130;
    rows[1][2].hi = upper;
    auto table = Table::make(rows);
    rows.clear();
    for (int i = 0; i < 2; ++i) assert(table.call()[1][2] == upper - 3);
    assert(prior.call() == 4);
    return 0;
}
