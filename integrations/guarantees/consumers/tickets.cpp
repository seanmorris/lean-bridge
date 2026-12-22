#include "owned_aggregates.hpp"
#include <cassert>
#include <utility>
#include <stdexcept>
#include <thread>
namespace api = lean_bridge::owned_aggregates;
namespace check = api::checked;
constexpr auto ok = OWNED_AGGREGATES_OK;
constexpr auto invalid = OWNED_AGGREGATES_INVALID_ARGUMENT;
constexpr auto closed = OWNED_AGGREGATES_CLOSED;
int main() {
    auto root = api::new_ticket(42, "ticket"), alias = root, retained = root.retain();
    static_assert(noexcept(check::check_retain_ticket(root)));
    assert(check::check_retain_ticket(root) == ok);
    assert(api::serial(alias) == 42);
    std::thread worker([&] { assert(check::check_retain_ticket(root) != ok); });
    worker.join();
    assert(check::check_retain_ticket(root) == ok);
#ifdef BORROW
    auto view = api::retain_ticket(root), leaf = api::retain_ticket(view);
    assert(check::check_transfer_ticket(view) == invalid);
    assert(check::check_mixed_ticket(root, alias) != ok);
    assert(check::check_mixed_ticket(view, root) != ok);
    assert(check::check_transfer_ticket(root) == ok);
    assert(api::serial(leaf) == 42 && !alias.is_closed());
    auto result = api::transfer_ticket(std::move(root));
    assert(check::check_retain_ticket(leaf) == closed);
    assert(check::check_transfer_ticket(alias) == closed);
    auto empty = api::copy_value(std::vector<api::Ticket>{});
    assert(check::check_move_array(empty) == ok);
    auto held = api::echo_array(empty);
    assert(check::check_move_array(held) == invalid);
    assert(api::move_array(std::move(empty))->empty());
    assert(held.is_closed());
#else
    std::vector<api::Ticket> repeated{root};
    assert(check::check_bundle(root, {}, repeated, {}, {}) == invalid);
    try { (void)api::bundle(std::move(root), {}, std::move(repeated), {}, {}); assert(false); }
    catch (const api::Error& e) { assert(e.status == invalid); }
    assert(!root.is_closed() && api::serial(repeated[0]) == 42);
    auto result = api::retain_ticket(std::move(root));
#endif
    assert(root.is_closed() && alias.is_closed());
    assert(check::check_retain_ticket(alias) == closed);
    assert(api::serial(result) == 42 && api::serial(retained) == 42);
    auto first = api::new_ticket(7, "guest"), second = api::new_ticket(9, "friend");
#ifdef BORROW
    auto value = api::copy_value(api::Bundle{first.get(), second.get(), {first.get()}, {}, {}});
#else
    api::Bundle value{first, second, {first, second, first}, {}, {}};
    auto broken = value;
    broken.spare = api::Ticket{};
    assert(check::check_echo_record(broken) == closed);
    assert(!value.primary.is_closed());
#endif
    unsigned calls = 0;
    api::Ticket escaped, independent;
    auto fail = [&](const api::Bundle& input) -> api::Bundle {
        ++calls;
        escaped = input.primary;
        independent = input.primary.retain();
        assert(api::serial(escaped) == 7);
#ifndef BORROW
        assert(check::check_echo_record(input) == invalid);
#endif
        throw std::logic_error("customer callback");
    };
#ifdef BORROW
    assert(check::check_move_record(value, fail) == ok);
#else
    assert(check::check_callback_record(value, fail) == ok);
#endif
    assert(!calls && check::check_echo_record(value) == ok);
    try {
#ifdef BORROW
        (void)api::move_record(std::move(value), fail);
#else
        (void)api::callback_record(std::move(value), fail);
#endif
        assert(false);
    } catch (const std::logic_error& e) { assert(std::string(e.what()) == "customer callback"); }
    assert(calls == 1 && escaped.is_closed() && api::serial(independent) == 7);
    assert(check::check_echo_record(value) == closed);
    assert(api::serial(api::new_ticket(12, "after")) == 12);
}
