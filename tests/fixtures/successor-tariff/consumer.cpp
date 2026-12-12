// Compile against the installed public C++20 API; no native handles or observer.
#include "tariff_quotes.hpp"
#include <cassert>
#include <cinttypes>
#include <cstdio>
#include <exception>

namespace api=lean_bridge::tariff_quotes;
using Quote=decltype(api::make_tariff(0).quote);
struct Failure {};

int main() {
    unsigned fields=0, visits=0, replies=0;
    const auto failure=std::make_exception_ptr(Failure{});
    const auto fallback=api::make_tariff(700).quote;
    bool fail=false;
    auto field=api::TariffInput{[&](uint32_t n) {
        ++fields; if (fail) std::rethrow_exception(failure); return 40u+n;
    }};
    const auto reject=[&](auto call) {
        try { (void)call(); assert(false); }
        catch (const Failure&) { assert(std::current_exception()==failure); }
    };
    for (uint32_t base : {40u,90u}) {
        auto src=api::make_tariff(base);
        auto repacked=api::pack_quote(src.quote);
        src.quote.close();
        auto visit=[&](const Quote& f,uint32_t n) {
            ++visits; if (fail) std::rethrow_exception(failure); return f(n);
        };
        auto choose=[&](uint32_t n) {
            assert(n==7); ++replies; if (fail) std::rethrow_exception(failure); return repacked.quote;
        };
        fail=true;
        reject([&]{return api::apply_tariff(field,2);});
        reject([&]{return api::visit_application_quote(repacked.quote,visit,3);});
        reject([&]{return api::staged_quote(api::with_recovery(choose,fallback),7,4);});
        fail=false;
        const auto wrap=repacked.quote(UINT32_MAX), field_value=api::apply_tariff(field,2);
        const auto visited=api::visit_application_quote(repacked.quote,visit,3);
        const auto chosen=api::staged_quote(api::with_recovery(choose,fallback),7,4);
        assert(wrap==base-1 && field_value==42 && visited==base+3 && chosen==base+4);
        repacked.quote.close();
        try { (void)repacked.quote(0); assert(false); }
        catch (const api::Error& e) { assert(e.status==TARIFF_QUOTES_CLOSED); }
        std::printf("tariff:%" PRIu32 ",%" PRIu32 ",%" PRIu32 ",%" PRIu32 "\n",wrap,field_value,visited,chosen);
    }
    assert(fields==4 && visits==4 && replies==4);
    std::printf("callbacks:%u,%u,%u\n",fields,visits,replies);
}
