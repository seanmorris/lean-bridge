// Only the installed headers, a C++20 compiler and the standard library.
#include <probe.hpp>
#include <iostream>
#include <cstdlib>
#include <sys/wait.h>
using namespace lean_bridge::probe;
using namespace std::string_literals;

static unsigned checks, refused;
#define CHECK(...) do { ++checks; if (!(__VA_ARGS__)) { std::cerr << "line " << __LINE__ << ": " #__VA_ARGS__ "\n"; std::abort(); } } while (0)
template<class F> void reject(int code, F call) {
  try { call(); }
  catch (const Error& e) { CHECK(e.status == code); ++refused; return; }
  catch (const detail::GraphConversionError& e) { CHECK(int(e.status) == code); ++refused; return; }
  CHECK(false);
}
static void clean(const Session& s) { CHECK(s.owners() == 0 && s.live() == 0 && s.arenas() == 0); }
static const Nat big = (Nat(1) << 4096) + 91;
static const std::string key = "n\0💠"s;
static const Tree leaf = TreeLeaf{big}, next = TreeLeaf{71};
static const Tree parent = TreeChildren{{leaf, next}};
static const TreeEntries raw{{{"x", leaf}, {"x", next}}}, map{{{"2", next}, {"10", leaf}}};
static const TreeEntries sorted{{{"10", leaf}, {"2", next}}};
static const NestedTree nest_leaf = NestedTreeLeaf{big};
static const NestedTree nest = NestedTreeBranch{{{{key, nest_leaf}}}};
static const CheckedNat good{big, 2}, bad{1, 0};

static void copies(const Session& s) {
  // Explicit public type spellings catch alias conflation.
  A a{33}; B b{57};
  CHECK(s.first(a) == a && s.second(b) == b);
  CHECK(s.swap_aliases({a,b},{b,a}) == std::make_pair(b,a));
  CHECK(s.repeated(a,a) == std::make_pair(a,a));
  CHECK(s.twice(good,good) == std::make_pair(good,good));
  CHECK(s.checked(good) == good && s.result_only(0) == std::nullopt);
  CHECK(s.result_only(9) == CheckedNat{9,9});
  CHECK(s.ordered({big,key},{key,71}) == std::make_pair(std::make_pair(big,key),std::make_pair(key,Nat(71))));
#define ROUND(fn, ...) do { auto input = __VA_ARGS__; CHECK(s.fn(input) == input); } while(0)
  ROUND(standard, EqBoxStringtoBEqX69293ace6600{key});
  ROUND(nested_box, BoxBoxNatXa3d2fa259440{{big}});
  ROUND(bare, BoxNatX147a015d954d{big});
  ROUND(width3, Width3NatX10ea96993390{big});
  ROUND(width4, Width4NatXbd3b5ba6c46a{99});
  ROUND(phantom, TreeTag{big});
  ROUND(box, TreeBox{parent});
  ROUND(tree, parent);
  ROUND(nested, nest);
  ROUND(entries, raw);
  ROUND(nat_chain, NatChain{big, Box<NatChain>(NatChain{91})});
  ROUND(text_chain, TextChain{key, Box<TextChain>(TextChain{"tail"})});
  ROUND(direct_chain, ChainNatX4714c02ae5a1{big});
  ROUND(inherited, NatChild{{big}, Box<NatChild>(NatChild{{7}})});
  ROUND(both, Even{Box<Odd>(Odd{Box<Even>(Even{})})});
  ROUND(left, LeftNat{big, Box<RightNatXacdd2451aa4a>(RightNatXacdd2451aa4a{})});
  ROUND(right, RightNat{Box<LeftNatX6e43cc965486>(LeftNatX6e43cc965486{big})});
  ROUND(outline, Outline{OutlineNode{{{OutlineTip{big}}}}});
  NatChain chain{1, Box<NatChain>(NatChain{2})};
  auto copy = chain;
  (*chain.tail)->item = 3;
  CHECK((*copy.tail)->item == 2 && s.nat_chain(copy) == copy);
  auto moved = std::move(chain);
  CHECK((*moved.tail)->item == 3);
  CHECK(s.entry_trees(map) == sorted && s.hash_trees(map) == sorted);
  CHECK(s.nested_trees(nest) == nest);
  reject(4,[&]{ s.entry_trees(raw); });
  reject(4,[&]{ s.hash_trees(raw); });
  reject(4,[&]{ s.bad_entries(map); });
  reject(4,[&]{ s.bad_nested(nest); });
  reject(4,[&]{ s.checked(bad); });
  reject(1,[&]{ s.tree(TreeLeaf{-1}); });
  reject(1,[&]{ s.text_chain(TextChain{"\xed\xa0\x80"}); });
  s.copy_fail_after(0);
  reject(3,[&]{ s.tree(parent); });
  s.copy_fail_after(SIZE_MAX);
  CHECK(s.tree(parent) == parent);
  clean(s);
}

static void views(const Session& s) {
  static_assert(!std::is_copy_constructible_v<View> && std::is_nothrow_move_constructible_v<View>);
  auto root = s.view_tree(s.tree(parent));
  auto child = root.child(0);
  auto kept = child.retain();
  auto moved = std::move(root);
  reject(VO_STALE, [&]{ root.snapshot_tree(); });
  CHECK(s.tree(child.pass_back().snapshot_tree()) == leaf);
  auto replacement = s.view_tree(next);
  auto changed = moved.replace_element(0, replacement);
  CHECK(changed.child(0).snapshot_tree() == next && child.snapshot_tree() == leaf);
  CHECK(moved.replace_variant(replacement).snapshot_tree() == next);
  reject(VO_REJECTED,[&]{ moved.replace_element(42, replacement); });
  auto ticket = moved.transfer();
  reject(VO_STALE,[&]{ child.snapshot_tree(); });
  auto taken = ticket.take();
  reject(VO_STALE,[&]{ ticket.take(); });
  CHECK(taken.pass_back().snapshot_tree() == parent && kept.snapshot_tree() == leaf);
  taken.close(); taken.close();
  replacement = std::move(kept);
  CHECK(replacement.snapshot_tree() == leaf);
  auto checked = s.view_checked(good);
  reject(VO_REJECTED,[&]{ checked.replace_fields(bad); });
  CHECK(checked.replace_fields({3,4}).snapshot_checked() == CheckedNat{3,4});
  CHECK(checked.pass_back().snapshot_checked() == good);
  auto ordinary = s.view_entries(raw);
  reject(VO_INVALID, [&]{ ordinary.lookup("x"); });
  CHECK(ordinary.pass_back().snapshot_entries() == raw);
  CHECK(s.view_nested(nest).pass_back().snapshot_nested() == nest);
  auto nested = s.view_nested_trees(nest);
  CHECK(nested.lookup(key).snapshot_nested() == nest_leaf && nested.pass_back().snapshot_nested() == nest);
  auto nested2 = nested.insert("new", nested.lookup(key));
  CHECK(nested2.remove("new").snapshot_nested() == nest);
  for (bool hash: {false,true}) {
    auto d = hash ? s.view_hash_trees(map) : s.view_entry_trees(map);
    CHECK(d.pass_back().snapshot_entries() == sorted);
    auto inserted = d.insert(key, replacement);
    CHECK(inserted.lookup(key).snapshot_tree() == leaf);
    reject(VO_MISSING,[&]{ d.lookup(key); });
    reject(VO_REJECTED,[&]{ inserted.insert(key, replacement); });
    CHECK(inserted.remove(key).snapshot_entries() == sorted && d.lookup("2").snapshot_tree() == next);
    Session other;
    auto foreign = other.view_tree(next);
    reject(VO_STALE,[&]{ d.insert("foreign", foreign); });
  }
  s.fail_after(0);
  reject(VO_ALLOC,[&]{ replacement.snapshot_tree(); });
  s.fail_after(SIZE_MAX);
  CHECK(replacement.snapshot_tree() == leaf);
}

int main() {
  Session s;
  copies(s); views(s); clean(s);
  try { auto owner = s.view_tree(parent); auto child = owner.child(0); throw 71; }
  catch (int value) { CHECK(value == 71); }
  clean(s);
  auto stranded = [] { Session temporary; return temporary.view_tree(leaf); }();
  reject(VO_STALE, [&]{ stranded.snapshot_tree(); });
  bool denied = false;
  std::thread t([&] { try { s.tree(parent); } catch(const Error& e) { denied = e.status == VO_STALE; } });
  t.join(); CHECK(denied);
  const auto pid = fork();
  if (pid == 0) {
    try { s.view_tree(leaf); } catch(const Error& e) { _exit(e.status == VO_STALE ? 0 : 2); }
    _exit(1);
  }
  int status = 0;
  CHECK(pid > 0 && waitpid(pid, &status, 0) == pid && status == 0);
  CHECK(s.tree(parent) == parent);
  clean(s); s.close(); s.close();
  reject(VO_STALE,[&]{ s.tree(leaf); });
  std::cout << "{\"host\":\"cpp\",\"checks\":" << checks << ",\"rejected\":" << refused << "}\n";
}
