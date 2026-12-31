/* Independent C11 consumer. Only installed declarations and system headers. */
#include <probe.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static unsigned checks, rejected, calls;
#define CHECK(x) do { ++checks; if (!(x)) { fprintf(stderr, "failed at %d: %s\n", __LINE__, #x); exit(1); } } while (0)
#define DROP(T,x) do { T##_clear(&(x)); T##_clear(&(x)); CHECK(probe_live()==0); } while (0)
#define ROUND(T,op,input,test) do { T copy={0}; CHECK(probe_##op##_graph(&(input), &copy)==0); ++calls; CHECK(test); DROP(T,copy); } while (0)
#define REJECT(T,expr,status) do { \
  T sentinel={0}; unsigned char saved[sizeof sentinel]; \
  memset((unsigned char *)&sentinel + 2*sizeof(void*), 0xa5, sizeof sentinel - 2*sizeof(void*)); \
  memcpy(saved, &sentinel, sizeof sentinel); CHECK((expr)==(status)); \
  CHECK(!memcmp(saved, &sentinel, sizeof sentinel)); CHECK(!probe_live()); \
  ++rejected; recover(); \
} while (0)

static const uint32_t limbs[]={27,0,0,0,5};
static const probe_scalar_nat_t big={.data=limbs,.length=5};
static const probe_scalar_nat_t n={.data=limbs,.length=1};
static const char text[]="a\0\xf0\x9f\x8c\x8d";
static const probe_scalar_string_t s={.data=text,.length=sizeof(text)-1};
static int number(probe_scalar_nat_t x) {
  return x.length==5 && x.data && x.data!=limbs && !memcmp(x.data,limbs,sizeof limbs);
}
static int string(probe_scalar_string_t x) {
  return x.length==s.length && x.data && x.data!=text && !memcmp(x.data,text,s.length);
}
static void recover(void) {
  probe_checked_nat_t input={.item=big,.count=n}, out={0};
  CHECK(!probe_checked_graph(&input,&out));
  CHECK(number(out.item) && out.count.length==1 && out.count.data[0]==27);
  DROP(probe_checked_nat_t,out);
}
static void records(void) {
  probe_a_t a={.item=big};
  probe_b_t b={.item=big};
  probe_box_nat_x147a015d954d_t bare={.item=big};
  probe_box_box_nat_xa3d2fa259440_t nested={.item=bare};
  probe_width3_nat_x10ea96993390_t w3={.item=big};
  probe_width4_nat_xbd3b5ba6c46a_t w4={.item=big};
  probe_tree_tag_t tag={.count=big};
  probe_eq_box_stringto_beq_x69293ace6600_t eq={.item=s};
  ROUND(probe_a_t,first,a,number(copy.item));
  ROUND(probe_b_t,second,b,number(copy.item));
  ROUND(probe_box_nat_x147a015d954d_t,bare,bare,number(copy.item));
  ROUND(probe_box_box_nat_xa3d2fa259440_t,nested_box,nested,number(copy.item.item));
  ROUND(probe_width3_nat_x10ea96993390_t,width3,w3,number(copy.item));
  ROUND(probe_width4_nat_xbd3b5ba6c46a_t,width4,w4,number(copy.item));
  ROUND(probe_tree_tag_t,phantom,tag,number(copy.count));
  ROUND(probe_eq_box_stringto_beq_x69293ace6600_t,standard,eq,string(copy.item));
  probe_graph_52ea19a0ef9c65c852a9_t aa={0};
  CHECK(!probe_repeated_graph(&a,&a,&aa)); ++calls;
  CHECK(number(aa.fst.item) && number(aa.snd.item) && aa.fst.item.data!=aa.snd.item.data);
  DROP(probe_graph_52ea19a0ef9c65c852a9_t,aa);
  probe_graph_d16972c9aa77f5a61ac2_t ab={.fst=a,.snd=b};
  probe_graph_a92ea077137b825f7980_t ba={.fst=b,.snd={.item=n}}, swapped={0};
  CHECK(!probe_swap_aliases_graph(&ab,&ba,&swapped)); ++calls;
  CHECK(number(swapped.fst.item) && swapped.snd.item.length==1);
  DROP(probe_graph_a92ea077137b825f7980_t,swapped);
  probe_graph_e2113722119d88c157e9_t ns={.fst=big,.snd=s};
  probe_graph_977d6ebf9a3cdc4eeeb2_t sn={.fst=s,.snd=n};
  probe_graph_5acaa6b6529a866c8b0a_t ordered={0};
  CHECK(!probe_ordered_graph(&ns,&sn,&ordered)); ++calls;
  CHECK(number(ordered.fst.fst) && string(ordered.fst.snd) && string(ordered.snd.fst) && ordered.snd.snd.length==1);
  DROP(probe_graph_5acaa6b6529a866c8b0a_t,ordered);
  a.item.data=NULL;
  REJECT(probe_a_t,probe_first_graph(&a,&sentinel),1);
  eq.item.data="\xff"; eq.item.length=1;
  REJECT(probe_eq_box_stringto_beq_x69293ace6600_t,probe_standard_graph(&eq,&sentinel),1);
}
static void chains(void) {
  probe_graph_743ff7eb74707479bda4_t no={0};
  probe_nat_chain_t tail={.item=big,.tail=&no};
  probe_graph_743ff7eb74707479bda4_t some={.has_value=1,.value=&tail};
  probe_nat_chain_t chain={.item=n,.tail=&some};
  ROUND(probe_nat_chain_t,nat_chain,chain,copy.tail!=&some && copy.tail->has_value && number(copy.tail->value->item) && !copy.tail->value->tail->has_value);
  probe_graph_1442a2157c0d5a471eb1_t end={0};
  probe_chain_nat_x4714c02ae5a1_t direct={.item=big,.tail=&end};
  ROUND(probe_chain_nat_x4714c02ae5a1_t,direct_chain,direct,number(copy.item) && !copy.tail->has_value);
  probe_graph_67fa3230988de12bcbd7_t none={0};
  probe_text_chain_t texts={.item=s,.tail=&none};
  ROUND(probe_text_chain_t,text_chain,texts,string(copy.item) && !copy.tail->has_value);
  probe_graph_a15b9e0be7eaf25dca2a_t empty={0};
  probe_nat_child_t last={.to_parent={.payload=big},.next=&empty};
  probe_graph_a15b9e0be7eaf25dca2a_t next={.has_value=1,.value=&last};
  probe_nat_child_t child={.to_parent={.payload=n},.next=&next};
  ROUND(probe_nat_child_t,inherited,child,copy.to_parent.payload.length==1 && number(copy.next->value->to_parent.payload));
  some.value=&chain;
  REJECT(probe_nat_chain_t,probe_nat_chain_graph(&chain,&sentinel),1);
  some.value=NULL;
  REJECT(probe_nat_chain_t,probe_nat_chain_graph(&chain,&sentinel),1);
  some.has_value=2;
  REJECT(probe_nat_chain_t,probe_nat_chain_graph(&chain,&sentinel),1);
  probe_nat_chain_t nodes[80]={0};
  probe_graph_743ff7eb74707479bda4_t links[80]={0};
  for (int i=0;i<80;++i) {
    nodes[i].item=n; nodes[i].tail=&links[i];
    if (i<79) { links[i].has_value=1; links[i].value=&nodes[i+1]; }
  }
  REJECT(probe_nat_chain_t,probe_nat_chain_graph(nodes,&sentinel),2);
  ROUND(probe_nat_chain_t,nat_chain,nodes[16],copy.tail->has_value);
}
static void mutual(void) {
  probe_graph_c3da546f39008afe1569_t nil={0};
  probe_odd_t odd={.next=&nil};
  probe_graph_6389df0f512823a70112_t yes={.has_value=1,.value=&odd};
  probe_even_t even={.next=&yes};
  ROUND(probe_even_t,both,even,copy.next->has_value && !copy.next->value->next->has_value);
  nil.has_value=1; nil.value=&even;
  REJECT(probe_even_t,probe_both_graph(&even,&sentinel),1);
  probe_graph_48fa19bb77f2c3ecda55_t stop={0};
  probe_right_nat_xacdd2451aa4a_t r={.next=&stop};
  probe_graph_27b0c2ffff762a485d75_t link={.has_value=1,.value=&r};
  probe_left_nat_t left={.value=big,.next=&link};
  ROUND(probe_left_nat_t,left,left,number(copy.value) && !copy.next->value->next->has_value);
  probe_graph_217912c7e3354aeb0301_t done={0};
  probe_right_nat_t right={.next=&done};
  ROUND(probe_right_nat_t,right,right,!copy.next->has_value);
}

static void trees(void) {
  probe_tree_t leaves[2]={
    {.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n=big},
    {.kind=PROBE_TREE_T_KIND_LEAF,.cases.leaf.n=n}
  };
  probe_tree_t tree={.kind=PROBE_TREE_T_KIND_CHILDREN,.cases.children.xs={.data=leaves,.length=2}};
  ROUND(probe_tree_t,tree,tree,copy.cases.children.xs.length==2 && number(copy.cases.children.xs.data[0].cases.leaf.n));
  probe_tree_box_t boxed={.item=tree};
  ROUND(probe_tree_box_t,box,boxed,copy.item.cases.children.xs.data!=leaves && number(copy.item.cases.children.xs.data[0].cases.leaf.n));
  probe_outline_t tip={.kind=PROBE_OUTLINE_T_KIND_TIP,.cases.tip.n=big};
  probe_outline_t node={.kind=PROBE_OUTLINE_T_KIND_NODE,.cases.node.children.items={.data=&tip,.length=1}};
  ROUND(probe_outline_t,outline,node,number(copy.cases.node.children.items.data[0].cases.tip.n));
  probe_graph_9e320bfe2751d12fe65a_t pairs[2]={{.fst=s,.snd=leaves[1]},{.fst=s,.snd=tree}};
  probe_tree_entries_t entries={.pairs={.data=pairs,.length=2}};
  ROUND(probe_tree_entries_t,entries,entries,copy.pairs.length==2 && string(copy.pairs.data[0].fst) &&
    string(copy.pairs.data[1].fst) && copy.pairs.data[0].snd.cases.leaf.n.length==1 &&
    number(copy.pairs.data[1].snd.cases.children.xs.data[0].cases.leaf.n));
  probe_graph_dd733bc1d12cd8b38110_t pair={.fst=s,.snd={.kind=PROBE_NESTED_TREE_T_KIND_LEAF,.cases.leaf.n=big}};
  probe_nested_tree_t branch={.kind=PROBE_NESTED_TREE_T_KIND_BRANCH,.cases.branch.children.pairs={.data=&pair,.length=1}};
  ROUND(probe_nested_tree_t,nested,branch,number(copy.cases.branch.children.pairs.data[0].snd.cases.leaf.n));
  probe_tree_t bad=tree;
  bad.kind=123;
  REJECT(probe_tree_t,probe_tree_graph(&bad,&sentinel),1);
  bad=tree; bad.cases.children.xs.length=SIZE_MAX;
  REJECT(probe_tree_t,probe_tree_graph(&bad,&sentinel),2);
  bad=tree; bad.cases.children.xs.length=1; bad.cases.children.xs.data=&bad;
  REJECT(probe_tree_t,probe_tree_graph(&bad,&sentinel),1);
  for(size_t i=0;i<3;++i) {
    probe_tree_t out={0};
    out.kind=731;
    probe_fail_after(i);
    CHECK(probe_tree_graph(&tree,&out)==3);
    probe_fail_after(SIZE_MAX);
    CHECK(out.kind==731 && !out._bridge_owner && !probe_live());
    ++rejected; recover();
  }
  for(int i=0;i<64;++i) {
    probe_tree_t out={0};
    CHECK(!probe_tree_graph(&tree,&out));
    CHECK(probe_live()==3);
    uint32_t status=probe_tree_graph(&tree,&out);
    CHECK(status==1 && probe_live()==3);
    CHECK(number(out.cases.children.xs.data[0].cases.leaf.n));
    DROP(probe_tree_t,out);
    ++rejected; recover();
  }
}

static void constructors(void) {
  probe_checked_nat_t good={.item=big,.count=n}, bad={.item=n};
  ROUND(probe_checked_nat_t,checked,good,number(copy.item) && copy.count.data[0]==27);
  probe_graph_2c74cdeb58d83417fcbe_t twice={0};
  CHECK(!probe_twice_graph(&good,&good,&twice)); ++calls;
  CHECK(number(twice.fst.item) && number(twice.snd.item));
  DROP(probe_graph_2c74cdeb58d83417fcbe_t,twice);
  probe_graph_6a1b31801492cd56e588_t result={0};
  CHECK(!probe_result_only_graph(&big,&result)); ++calls;
  CHECK(result.has_value && number(result.value.item) && number(result.value.count));
  DROP(probe_graph_6a1b31801492cd56e588_t,result);
  probe_scalar_nat_t zero={0};
  CHECK(!probe_result_only_graph(&zero,&result) && !result.has_value);
  DROP(probe_graph_6a1b31801492cd56e588_t,result);
  REJECT(probe_checked_nat_t,probe_checked_graph(&bad,&sentinel),4);
  REJECT(probe_graph_2c74cdeb58d83417fcbe_t,probe_twice_graph(&good,&bad,&sentinel),4);
  REJECT(probe_graph_2c74cdeb58d83417fcbe_t,probe_twice_graph(&bad,&good,&sentinel),4);
}

int main(void) {
  probe_a_t a={.item=n}, untouched={0};
  CHECK(probe_open(PROBE_ABI+1,PROBE_ID)==5);
  CHECK(probe_open(PROBE_ABI,"different bundle")==5);
  CHECK(probe_first_graph(&a,&untouched)==5 && !untouched.item.data);
  CHECK(!probe_open(PROBE_ABI,PROBE_ID));
  CHECK(probe_open(PROBE_ABI, "stale")==5);
  CHECK(probe_first_graph(&a,&untouched)==5 && !untouched.item.data);
  CHECK(!probe_open(PROBE_ABI,PROBE_ID));
  records(); chains(); mutual(); trees(); constructors();
  CHECK(calls==27 && !probe_live());
  printf("{\"host\":\"c\",\"checks\":%u,\"rejected\":%u,\"live\":%zu}\n", checks, rejected, probe_live());
  return 0;
}
