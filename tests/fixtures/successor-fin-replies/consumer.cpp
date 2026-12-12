// Only the installed API. Returning none is valid even when the bound is zero.
#include <finreplies.hpp>
#include <cassert>
#include <iostream>
#include <optional>
#include <string>
namespace fr=lean_bridge::finreplies;
using fr::Nat;
int main() {
    unsigned calls=0,continuations=0;
    std::optional<Nat> choice; bool echo=true;
    auto first=[&](Nat n)->std::optional<Nat>{ ++calls; return echo?std::optional<Nat>(n):choice; };
    auto next=[&](Nat n)->Nat{ ++continuations; return n*2; };
    auto reject=[](auto call,const std::string& bound){
        try { (void)call(); assert(false); }
        catch(const fr::Error& e) {
            assert(e.status==FINREPLIES_STATUS_INVALID_ARGUMENT && e.code==FINREPLIES_ERROR_INVALID_ARGUMENT);
            assert(e.what()=="callback result? is not below its Fin "+bound+" bound");
        }
    };
    const Nat initial=fr::maybe(first); assert(initial==100 && calls==4);
    echo=false; assert(fr::maybe(first)==28 && fr::none0(first)==11);
    choice=0; reject([&]{return fr::none0(first);},"0");
    Nat recovered;
    for (unsigned i=0;i<2;++i) {
        calls=0; choice=5+i; reject([&]{return fr::twice(first,next);},"5"); assert(calls==1 && continuations==i);
        choice=4; recovered=fr::twice(first,next); assert(recovered==150 && continuations==i+1);
    }
    const Nat limit("184467440737095516170"); choice=limit; reject([&]{return fr::wide(first);},limit.str());
    choice=limit-1; const Nat wide=fr::wide(first); assert(wide==limit);
    std::cout<<"replies:"<<initial<<','<<recovered<<','<<continuations<<','<<wide<<'\n';
}
