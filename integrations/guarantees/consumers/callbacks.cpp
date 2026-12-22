#include <callbacksubtypes.hpp>
#include <cassert>
#include <iostream>
#include <thread>
#include <utility>

namespace api = lean_bridge::callbacksubtypes;
using api::Nat;
using api::checked::Issue;
using Path = std::vector<api::checked::PathPart>;

template<class F> std::optional<Issue> failed(F run) {
    try { run(); }
    catch (const api::Error& error) {
        assert(error.status == CALLBACKSUBTYPES_STATUS_INVALID_ARGUMENT);
        return error.issue;
    }
    std::abort();
}

int main() {
    auto nested = api::make_closure(1);
    int calls = 0;
    Nat answer = 0;
    auto handler = api::with_recovery([&](const Nat& input) -> Nat {
        ++calls;
        assert(input == 1);
        auto inner = failed([&] { nested(0); });
        assert(inner && inner->argument == 0 && inner->path.empty());
        assert(inner->code == "validation.closure.argument");
        return answer;
    }, Nat(0));
    auto invalid = api::checked::check_call_host(handler);
    assert(invalid && invalid->code == "validation.callback.recovery");
    assert(invalid->argument == 0 && invalid->path == Path{std::string("recovery")});
    auto rejected = failed([&] { api::call_host(handler); });
    assert(rejected && rejected->code == invalid->code && rejected->path == invalid->path);
    handler.recovery = 1;
    assert(!api::checked::check_call_host(handler));
    assert(calls == 0);
    auto bad_reply = failed([&] { api::call_host(handler); });
    assert(calls == 1 && bad_reply && bad_reply->argument == 0);
    assert(bad_reply->code == "validation.callback.result");
    assert(bad_reply->path == Path{std::string("result")});
    answer = 2;
    assert(api::call_host(handler) == 2 && calls == 2);
    assert(!failed([&] { nested(-1); }));
    struct CustomerError {};
    bool caught = false;
    try {
        api::call_host(api::with_recovery([&](const Nat&) -> Nat {
            ++calls;
            throw CustomerError{};
        }, Nat(1)));
    } catch (const CustomerError&) { caught = true; }
    assert(caught && calls == 3 && api::call_host(handler) == 2 && calls == 4);
    auto returned = api::make_container_closure(1);
    auto stale = std::move(returned);
    assert(returned.is_closed() && !failed([&] { returned({}); }));
    auto issue = failed([&] { stale({std::nullopt, Nat(0)}); });
    assert(issue && issue->code == "validation.closure.argument" && issue->argument == 0);
    assert(!stale({std::nullopt, Nat(1)}));
    auto mixed = api::make_mixed_closure(1);
    auto second = failed([&] { mixed(0, 0); });
    assert(second && second->argument == 1 && second->path.empty());
    assert(mixed(0, 5) == 5);
    std::thread other([&] { assert(!failed([&] { mixed(0, 0); })); });
    other.join();
    assert(mixed(0, 4) == 4);
    stale.close();
    assert(stale.is_closed() && !failed([&] { stale({}); }));
    assert((issue->path == Path{size_t(1), std::string("value")}));
    assert(nested(3) == 3);
    std::cout << "Callback checks passed\n";
}
