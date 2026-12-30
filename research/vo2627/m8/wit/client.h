#include "counts.h"
static probe_wasmtime *session;
static uint32_t checked_error(wasmtime_error_t *error) {
  if (!error) return 0;
  wasm_name_t msg;
  wasmtime_error_message(error,&msg);
  char *text=calloc(msg.size+1,1);
  if (!text) abort();
  memcpy(text,msg.data,msg.size);
  uint32_t status;
  if (strstr(text,"Unavailable component session")) status=5;
  else if (strstr(text,"Checked value refused")) status=4;
  else if (strstr(text,"Native allocation refused")) status=3;
  else if (strstr(text,"Wire budget")) status=2;
  else if (strstr(text,"Wire input") || strstr(text,"Graph output requires")) status=1;
  else { fprintf(stderr,"Unexpected failure: %s\n",text); exit(2); }
  free(text);
  wasm_name_delete(&msg);
  wasmtime_error_delete(error);
  return status;
}
#include "redirect.h"
