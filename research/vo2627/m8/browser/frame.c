/* Private synchronous frames. No raw pointers cross the public API.
 * A malformed internal frame traps and retires this instance. */
#include "probe.h"
#include "views.h"
#include <stdlib.h>
#include <string.h>
#include <stdint.h>

enum { CAP = 16 * 1024 * 1024, MAX_NODES = 262144 };
static size_t bytes, nodes, memory, response, capacity;
static const unsigned char *input;
static unsigned char *output;
typedef struct Block { struct Block *prev; max_align_t alignment; } Block;
static Block *head;
static vo_runtime *session;

static void *reserve(size_t count, size_t width) {
  if (!count) return NULL;
  if (!width || count > memory / width) __builtin_trap();
  memory -= count * width;
  Block *block = calloc(1,sizeof *block + count * width);
  if (!block) __builtin_trap();
  block->prev = head;
  head = block;
  return block + 1;
}
static void read_data(void *data, size_t size) {
  if (size > bytes) __builtin_trap();
  if (size) memcpy(data,input,size);
  input += size;
  bytes -= size;
}
static void write_data(const void *data, size_t size) {
  if (size > CAP-response) __builtin_trap();
  if (size+response > capacity) {
    size_t next = capacity ? capacity : 256;
    while (next < size+response) next *= 2;
    output = realloc(output,next);
    if (!output) __builtin_trap();
    capacity = next;
  }
  if (size) memcpy(output+response,data,size);
  response += size;
}
static uint32_t get_word(void) { uint32_t v; read_data(&v,4); return v; }
static void put_word(uint32_t v) { write_data(&v,4); }
static void enter(size_t depth) {
  if (depth > 128 || !nodes) __builtin_trap();
  --nodes;
}
#define exit(code) __builtin_trap()
#include "dispatch.inc"
#undef exit
#include "perform.inc"

unsigned char *answer(void) { return output; }
size_t length(void) { return response; }
int run_frame(const unsigned char *data, size_t size, int copy) {
  if (size < 4 || size > CAP + 76) return VO_LIMIT;
  input = data;
  bytes = size;
  memory = CAP;
  nodes = MAX_NODES;
  response = 0;
  const uint32_t op = get_word();
  int status;
  if (!session) {
    if (op || bytes!=68 || copy) return VO_INVALID;
    uint32_t version = get_word();
    char id[65]={0};
    read_data(id,64);
    status = vo_open(version,id,&session);
  } else if (copy) {
    status = dispatch(op);
  } else if (op==18 && !bytes) {
    status = vo_destroy(&session);
    free(output);
    output = NULL;
    capacity = 0;
  } else {
    status = perform(session,op);
  }
  while (head) {
    Block *prev = head->prev;
    free(head);
    head = prev;
  }
  if (bytes || probe_live() || (status && response)) __builtin_trap();
  return status;
}
