#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <gmp.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef enum genericrecords_gmp_status { GENERICRECORDS_GMP_STATUS_OK = 0, GENERICRECORDS_GMP_STATUS_INVALID_ARGUMENT = 1, GENERICRECORDS_GMP_STATUS_RUNTIME_UNAVAILABLE = 2, GENERICRECORDS_GMP_STATUS_RUNTIME_REJECTED = 3, GENERICRECORDS_GMP_STATUS_DECLARED_ERROR = 4, GENERICRECORDS_GMP_STATUS_UNEXPECTED_ERROR = 5 } genericrecords_gmp_status;
typedef enum genericrecords_gmp_error_code { GENERICRECORDS_GMP_ERROR_NONE = 0, GENERICRECORDS_GMP_ERROR_INVALID_ARGUMENT = 1, GENERICRECORDS_GMP_ERROR_RUNTIME_UNAVAILABLE = 2, GENERICRECORDS_GMP_ERROR_UNEXPECTED = 65535 } genericrecords_gmp_error_code;
typedef struct { genericrecords_gmp_error_code code; const char* message; size_t message_length; } genericrecords_gmp_error;
typedef mpz_t genericrecords_gmp_nat;
typedef struct genericrecords_gmp_nat_box_again genericrecords_gmp_nat_box_again;
typedef struct genericrecords_gmp_nat_box genericrecords_gmp_nat_box;
typedef struct genericrecords_gmp_list_lean_generic_records_nat_box_span genericrecords_gmp_list_lean_generic_records_nat_box_span;
typedef struct genericrecords_gmp_option_list_lean_generic_records_nat_box_value genericrecords_gmp_option_list_lean_generic_records_nat_box_value;
typedef struct genericrecords_gmp_option_nat_value genericrecords_gmp_option_nat_value;
typedef struct genericrecords_gmp_maybe_box genericrecords_gmp_maybe_box;
typedef struct genericrecords_gmp_string genericrecords_gmp_string;
typedef struct genericrecords_gmp_marker_tag genericrecords_gmp_marker_tag;
typedef struct genericrecords_gmp_tagged_nat genericrecords_gmp_tagged_nat;
typedef struct genericrecords_gmp_text_box genericrecords_gmp_text_box;
typedef struct genericrecords_gmp_word_pair genericrecords_gmp_word_pair;
typedef struct genericrecords_gmp_box_pair genericrecords_gmp_box_pair;
void genericrecords_gmp_nat_init(mpz_ptr value);
void genericrecords_gmp_nat_clear(mpz_ptr value);
struct genericrecords_gmp_nat_box_again {
  genericrecords_gmp_nat value;
  genericrecords_gmp_nat count;
};
void genericrecords_gmp_nat_box_again_init(genericrecords_gmp_nat_box_again* value);
void genericrecords_gmp_nat_box_again_clear(genericrecords_gmp_nat_box_again* value);
struct genericrecords_gmp_nat_box {
  genericrecords_gmp_nat value;
  genericrecords_gmp_nat count;
};
void genericrecords_gmp_nat_box_init(genericrecords_gmp_nat_box* value);
void genericrecords_gmp_nat_box_clear(genericrecords_gmp_nat_box* value);
struct genericrecords_gmp_list_lean_generic_records_nat_box_span { const genericrecords_gmp_nat_box *data; size_t length; void *owner; void (*release)(void*); };
void genericrecords_gmp_list_lean_generic_records_nat_box_span_init(genericrecords_gmp_list_lean_generic_records_nat_box_span* value);
void genericrecords_gmp_list_lean_generic_records_nat_box_span_clear(genericrecords_gmp_list_lean_generic_records_nat_box_span* value);
struct genericrecords_gmp_option_list_lean_generic_records_nat_box_value {
  uint8_t has_value;
  genericrecords_gmp_list_lean_generic_records_nat_box_span value;
};
void genericrecords_gmp_option_list_lean_generic_records_nat_box_value_init(genericrecords_gmp_option_list_lean_generic_records_nat_box_value* value);
void genericrecords_gmp_option_list_lean_generic_records_nat_box_value_clear(genericrecords_gmp_option_list_lean_generic_records_nat_box_value* value);
struct genericrecords_gmp_option_nat_value {
  uint8_t has_value;
  genericrecords_gmp_nat value;
};
void genericrecords_gmp_option_nat_value_init(genericrecords_gmp_option_nat_value* value);
void genericrecords_gmp_option_nat_value_clear(genericrecords_gmp_option_nat_value* value);
struct genericrecords_gmp_maybe_box {
  genericrecords_gmp_option_nat_value value;
  genericrecords_gmp_nat count;
};
void genericrecords_gmp_maybe_box_init(genericrecords_gmp_maybe_box* value);
void genericrecords_gmp_maybe_box_clear(genericrecords_gmp_maybe_box* value);
struct genericrecords_gmp_string { const char *data; size_t length; void *owner; void (*release)(void*); };
void genericrecords_gmp_string_init(genericrecords_gmp_string* value);
void genericrecords_gmp_string_clear(genericrecords_gmp_string* value);
struct genericrecords_gmp_marker_tag {
  genericrecords_gmp_string label;
};
void genericrecords_gmp_marker_tag_init(genericrecords_gmp_marker_tag* value);
void genericrecords_gmp_marker_tag_clear(genericrecords_gmp_marker_tag* value);
struct genericrecords_gmp_tagged_nat {
  genericrecords_gmp_string tag;
  genericrecords_gmp_nat payload;
};
void genericrecords_gmp_tagged_nat_init(genericrecords_gmp_tagged_nat* value);
void genericrecords_gmp_tagged_nat_clear(genericrecords_gmp_tagged_nat* value);
struct genericrecords_gmp_text_box {
  genericrecords_gmp_string value;
  genericrecords_gmp_nat count;
};
void genericrecords_gmp_text_box_init(genericrecords_gmp_text_box* value);
void genericrecords_gmp_text_box_clear(genericrecords_gmp_text_box* value);
struct genericrecords_gmp_word_pair {
  genericrecords_gmp_string first;
  genericrecords_gmp_nat second;
};
void genericrecords_gmp_word_pair_init(genericrecords_gmp_word_pair* value);
void genericrecords_gmp_word_pair_clear(genericrecords_gmp_word_pair* value);
struct genericrecords_gmp_box_pair {
  genericrecords_gmp_nat_box first;
  genericrecords_gmp_text_box second;
};
void genericrecords_gmp_box_pair_init(genericrecords_gmp_box_pair* value);
void genericrecords_gmp_box_pair_clear(genericrecords_gmp_box_pair* value);

genericrecords_gmp_status genericrecords_gmp_again(genericrecords_gmp_nat_box_again const* _lb_arg0, genericrecords_gmp_nat_box_again* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_bump(genericrecords_gmp_nat_box const* _lb_arg0, genericrecords_gmp_nat_box* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_first_boxes(mpz_srcptr _lb_arg0, genericrecords_gmp_option_list_lean_generic_records_nat_box_value* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_or_zero(genericrecords_gmp_maybe_box const* _lb_arg0, mpz_ptr out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_relabel(genericrecords_gmp_marker_tag const* _lb_arg0, genericrecords_gmp_marker_tag* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_retag(genericrecords_gmp_tagged_nat const* _lb_arg0, genericrecords_gmp_tagged_nat* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_shout(genericrecords_gmp_text_box const* _lb_arg0, genericrecords_gmp_text_box* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_swap_named(genericrecords_gmp_word_pair const* _lb_arg0, genericrecords_gmp_word_pair* out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_total(genericrecords_gmp_list_lean_generic_records_nat_box_span const* _lb_arg0, mpz_ptr out, genericrecords_gmp_error* error);
genericrecords_gmp_status genericrecords_gmp_unpair(genericrecords_gmp_box_pair const* _lb_arg0, mpz_ptr out, genericrecords_gmp_error* error);
#ifdef __cplusplus
}
#endif
