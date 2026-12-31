#ifndef GENERICRECORDS_H
#define GENERICRECORDS_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#ifdef __cplusplus
extern "C" {
#endif

#define GENERICRECORDS_BINDING_ABI_VERSION 1u
#define GENERICRECORDS_BINDING_IR_SHA256 "a24fb3b909e2258f2a6b66e793a9b5e4d8cf417dc5b97e064d983e0c2882ef8d"

typedef enum genericrecords_status {
  GENERICRECORDS_STATUS_OK = 0,
  GENERICRECORDS_STATUS_INVALID_ARGUMENT = 1,
  GENERICRECORDS_STATUS_RUNTIME_UNAVAILABLE = 2,
  GENERICRECORDS_STATUS_RUNTIME_REJECTED = 3,
  GENERICRECORDS_STATUS_DECLARED_ERROR = 4,
  GENERICRECORDS_STATUS_UNEXPECTED_ERROR = 5
} genericrecords_status;

typedef enum genericrecords_error_code {
  GENERICRECORDS_ERROR_NONE = 0,
  GENERICRECORDS_ERROR_INVALID_ARGUMENT = 1,
  GENERICRECORDS_ERROR_RUNTIME_UNAVAILABLE = 2,
  GENERICRECORDS_ERROR_UNEXPECTED = 65535
} genericrecords_error_code;

typedef struct genericrecords_error {
  genericrecords_error_code code;
  const char *message;
  size_t message_length;
} genericrecords_error;

typedef struct genericrecords_list_lean_generic_records_nat_box_span genericrecords_list_lean_generic_records_nat_box_span;
typedef struct genericrecords_nat genericrecords_nat;
typedef struct genericrecords_string genericrecords_string;
typedef struct genericrecords_nat_box genericrecords_nat_box;
typedef struct genericrecords_text_box genericrecords_text_box;
typedef struct genericrecords_box_pair genericrecords_box_pair;
typedef struct genericrecords_marker genericrecords_marker;
typedef struct genericrecords_marker_tag genericrecords_marker_tag;
typedef struct genericrecords_option_nat_value genericrecords_option_nat_value;
typedef struct genericrecords_maybe_box genericrecords_maybe_box;
typedef struct genericrecords_nat_box_again genericrecords_nat_box_again;
typedef struct genericrecords_tagged_nat genericrecords_tagged_nat;
typedef struct genericrecords_word_pair genericrecords_word_pair;
typedef struct genericrecords_option_list_lean_generic_records_nat_box_value genericrecords_option_list_lean_generic_records_nat_box_value;

typedef struct genericrecords_list_lean_generic_records_nat_box_span {
  const genericrecords_nat_box *data;
  size_t length;
  void *owner;
  void (*release)(void *owner);
} genericrecords_list_lean_generic_records_nat_box_span;

void genericrecords_list_lean_generic_records_nat_box_span_clear(genericrecords_list_lean_generic_records_nat_box_span *value);

typedef struct genericrecords_nat {
  const uint32_t *data;
  size_t length;
  void *owner;
  void (*release)(void *owner);
} genericrecords_nat;

void genericrecords_nat_clear(genericrecords_nat *value);

typedef struct genericrecords_string {
  const char *data;
  size_t length;
  void *owner;
  void (*release)(void *owner);
} genericrecords_string;

void genericrecords_string_clear(genericrecords_string *value);

typedef struct genericrecords_nat_box {
  genericrecords_nat value;
  genericrecords_nat count;
} genericrecords_nat_box;

void genericrecords_nat_box_clear(genericrecords_nat_box *value);

typedef struct genericrecords_text_box {
  genericrecords_string value;
  genericrecords_nat count;
} genericrecords_text_box;

void genericrecords_text_box_clear(genericrecords_text_box *value);

typedef struct genericrecords_box_pair {
  genericrecords_nat_box first;
  genericrecords_text_box second;
} genericrecords_box_pair;

void genericrecords_box_pair_clear(genericrecords_box_pair *value);

typedef struct genericrecords_marker {
  genericrecords_nat id;
} genericrecords_marker;

void genericrecords_marker_clear(genericrecords_marker *value);

typedef struct genericrecords_marker_tag {
  genericrecords_string label;
} genericrecords_marker_tag;

void genericrecords_marker_tag_clear(genericrecords_marker_tag *value);

typedef struct genericrecords_option_nat_value {
  uint8_t has_value;
  genericrecords_nat value;
} genericrecords_option_nat_value;

void genericrecords_option_nat_value_clear(genericrecords_option_nat_value *value);

typedef struct genericrecords_maybe_box {
  genericrecords_option_nat_value value;
  genericrecords_nat count;
} genericrecords_maybe_box;

void genericrecords_maybe_box_clear(genericrecords_maybe_box *value);

typedef struct genericrecords_nat_box_again {
  genericrecords_nat value;
  genericrecords_nat count;
} genericrecords_nat_box_again;

void genericrecords_nat_box_again_clear(genericrecords_nat_box_again *value);

typedef struct genericrecords_tagged_nat {
  genericrecords_string tag;
  genericrecords_nat payload;
} genericrecords_tagged_nat;

void genericrecords_tagged_nat_clear(genericrecords_tagged_nat *value);

typedef struct genericrecords_word_pair {
  genericrecords_string first;
  genericrecords_nat second;
} genericrecords_word_pair;

void genericrecords_word_pair_clear(genericrecords_word_pair *value);

typedef struct genericrecords_option_list_lean_generic_records_nat_box_value {
  uint8_t has_value;
  genericrecords_list_lean_generic_records_nat_box_span value;
} genericrecords_option_list_lean_generic_records_nat_box_value;

void genericrecords_option_list_lean_generic_records_nat_box_value_clear(genericrecords_option_list_lean_generic_records_nat_box_value *value);

typedef genericrecords_list_lean_generic_records_nat_box_span genericrecords_boxes_t;
static inline void genericrecords_boxes_t_init(genericrecords_boxes_t *value) { if (value) memset(value, 0, sizeof(*value)); }
static inline void genericrecords_boxes_t_clear(genericrecords_boxes_t *value) { genericrecords_list_lean_generic_records_nat_box_span_clear(value); }

genericrecords_status genericrecords_again(const genericrecords_nat_box_again *arg0, genericrecords_nat_box_again *out, genericrecords_error *error);
genericrecords_status genericrecords_bump(const genericrecords_nat_box *arg0, genericrecords_nat_box *out, genericrecords_error *error);
genericrecords_status genericrecords_first_boxes(const genericrecords_nat *arg0, genericrecords_option_list_lean_generic_records_nat_box_value *out, genericrecords_error *error);
genericrecords_status genericrecords_or_zero(const genericrecords_maybe_box *arg0, genericrecords_nat *out, genericrecords_error *error);
genericrecords_status genericrecords_relabel(const genericrecords_marker_tag *arg0, genericrecords_marker_tag *out, genericrecords_error *error);
genericrecords_status genericrecords_retag(const genericrecords_tagged_nat *arg0, genericrecords_tagged_nat *out, genericrecords_error *error);
genericrecords_status genericrecords_shout(const genericrecords_text_box *arg0, genericrecords_text_box *out, genericrecords_error *error);
genericrecords_status genericrecords_swap_named(const genericrecords_word_pair *arg0, genericrecords_word_pair *out, genericrecords_error *error);
genericrecords_status genericrecords_total(const genericrecords_list_lean_generic_records_nat_box_span *arg0, genericrecords_nat *out, genericrecords_error *error);
genericrecords_status genericrecords_unpair(const genericrecords_box_pair *arg0, genericrecords_nat *out, genericrecords_error *error);

#ifdef __cplusplus
}
#endif

#endif /* GENERICRECORDS_H */
