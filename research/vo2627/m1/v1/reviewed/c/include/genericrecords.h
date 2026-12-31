#pragma once
#include "detail/genericrecords_gmp.h"
typedef genericrecords_gmp_status genericrecords_status;
typedef genericrecords_gmp_error_code genericrecords_error_code;
typedef genericrecords_gmp_error genericrecords_error;
#define GENERICRECORDS_STATUS_OK GENERICRECORDS_GMP_STATUS_OK
#define GENERICRECORDS_STATUS_INVALID_ARGUMENT GENERICRECORDS_GMP_STATUS_INVALID_ARGUMENT
#define GENERICRECORDS_STATUS_RUNTIME_UNAVAILABLE GENERICRECORDS_GMP_STATUS_RUNTIME_UNAVAILABLE
#define GENERICRECORDS_STATUS_RUNTIME_REJECTED GENERICRECORDS_GMP_STATUS_RUNTIME_REJECTED
#define GENERICRECORDS_STATUS_DECLARED_ERROR GENERICRECORDS_GMP_STATUS_DECLARED_ERROR
#define GENERICRECORDS_STATUS_UNEXPECTED_ERROR GENERICRECORDS_GMP_STATUS_UNEXPECTED_ERROR
#define GENERICRECORDS_ERROR_NONE GENERICRECORDS_GMP_ERROR_NONE
#define GENERICRECORDS_ERROR_INVALID_ARGUMENT GENERICRECORDS_GMP_ERROR_INVALID_ARGUMENT
#define GENERICRECORDS_ERROR_RUNTIME_UNAVAILABLE GENERICRECORDS_GMP_ERROR_RUNTIME_UNAVAILABLE
#define GENERICRECORDS_ERROR_UNEXPECTED GENERICRECORDS_GMP_ERROR_UNEXPECTED
typedef genericrecords_gmp_nat genericrecords_nat;
static inline void genericrecords_nat_init(mpz_ptr value) { genericrecords_gmp_nat_init(value); }
static inline void genericrecords_nat_clear(mpz_ptr value) { genericrecords_gmp_nat_clear(value); }
typedef genericrecords_gmp_nat_box_again genericrecords_nat_box_again;
static inline void genericrecords_nat_box_again_init(genericrecords_gmp_nat_box_again* value) { genericrecords_gmp_nat_box_again_init(value); }
static inline void genericrecords_nat_box_again_clear(genericrecords_gmp_nat_box_again* value) { genericrecords_gmp_nat_box_again_clear(value); }
typedef genericrecords_gmp_nat_box genericrecords_nat_box;
static inline void genericrecords_nat_box_init(genericrecords_gmp_nat_box* value) { genericrecords_gmp_nat_box_init(value); }
static inline void genericrecords_nat_box_clear(genericrecords_gmp_nat_box* value) { genericrecords_gmp_nat_box_clear(value); }
typedef genericrecords_gmp_list_lean_generic_records_nat_box_span genericrecords_list_lean_generic_records_nat_box_span;
static inline void genericrecords_list_lean_generic_records_nat_box_span_init(genericrecords_gmp_list_lean_generic_records_nat_box_span* value) { genericrecords_gmp_list_lean_generic_records_nat_box_span_init(value); }
static inline void genericrecords_list_lean_generic_records_nat_box_span_clear(genericrecords_gmp_list_lean_generic_records_nat_box_span* value) { genericrecords_gmp_list_lean_generic_records_nat_box_span_clear(value); }
typedef genericrecords_gmp_option_list_lean_generic_records_nat_box_value genericrecords_option_list_lean_generic_records_nat_box_value;
static inline void genericrecords_option_list_lean_generic_records_nat_box_value_init(genericrecords_gmp_option_list_lean_generic_records_nat_box_value* value) { genericrecords_gmp_option_list_lean_generic_records_nat_box_value_init(value); }
static inline void genericrecords_option_list_lean_generic_records_nat_box_value_clear(genericrecords_gmp_option_list_lean_generic_records_nat_box_value* value) { genericrecords_gmp_option_list_lean_generic_records_nat_box_value_clear(value); }
typedef genericrecords_gmp_option_nat_value genericrecords_option_nat_value;
static inline void genericrecords_option_nat_value_init(genericrecords_gmp_option_nat_value* value) { genericrecords_gmp_option_nat_value_init(value); }
static inline void genericrecords_option_nat_value_clear(genericrecords_gmp_option_nat_value* value) { genericrecords_gmp_option_nat_value_clear(value); }
typedef genericrecords_gmp_maybe_box genericrecords_maybe_box;
static inline void genericrecords_maybe_box_init(genericrecords_gmp_maybe_box* value) { genericrecords_gmp_maybe_box_init(value); }
static inline void genericrecords_maybe_box_clear(genericrecords_gmp_maybe_box* value) { genericrecords_gmp_maybe_box_clear(value); }
typedef genericrecords_gmp_string genericrecords_string;
static inline void genericrecords_string_init(genericrecords_gmp_string* value) { genericrecords_gmp_string_init(value); }
static inline void genericrecords_string_clear(genericrecords_gmp_string* value) { genericrecords_gmp_string_clear(value); }
typedef genericrecords_gmp_marker_tag genericrecords_marker_tag;
static inline void genericrecords_marker_tag_init(genericrecords_gmp_marker_tag* value) { genericrecords_gmp_marker_tag_init(value); }
static inline void genericrecords_marker_tag_clear(genericrecords_gmp_marker_tag* value) { genericrecords_gmp_marker_tag_clear(value); }
typedef genericrecords_gmp_tagged_nat genericrecords_tagged_nat;
static inline void genericrecords_tagged_nat_init(genericrecords_gmp_tagged_nat* value) { genericrecords_gmp_tagged_nat_init(value); }
static inline void genericrecords_tagged_nat_clear(genericrecords_gmp_tagged_nat* value) { genericrecords_gmp_tagged_nat_clear(value); }
typedef genericrecords_gmp_text_box genericrecords_text_box;
static inline void genericrecords_text_box_init(genericrecords_gmp_text_box* value) { genericrecords_gmp_text_box_init(value); }
static inline void genericrecords_text_box_clear(genericrecords_gmp_text_box* value) { genericrecords_gmp_text_box_clear(value); }
typedef genericrecords_gmp_word_pair genericrecords_word_pair;
static inline void genericrecords_word_pair_init(genericrecords_gmp_word_pair* value) { genericrecords_gmp_word_pair_init(value); }
static inline void genericrecords_word_pair_clear(genericrecords_gmp_word_pair* value) { genericrecords_gmp_word_pair_clear(value); }
typedef genericrecords_gmp_box_pair genericrecords_box_pair;
static inline void genericrecords_box_pair_init(genericrecords_gmp_box_pair* value) { genericrecords_gmp_box_pair_init(value); }
static inline void genericrecords_box_pair_clear(genericrecords_gmp_box_pair* value) { genericrecords_gmp_box_pair_clear(value); }
typedef genericrecords_list_lean_generic_records_nat_box_span genericrecords_boxes_t;
static inline void genericrecords_boxes_t_init(genericrecords_boxes_t* value) { genericrecords_list_lean_generic_records_nat_box_span_init(value); }
static inline void genericrecords_boxes_t_clear(genericrecords_boxes_t* value) { genericrecords_list_lean_generic_records_nat_box_span_clear(value); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.again (GenericRecords.lean:42).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_again(genericrecords_nat_box_again const* arg0, genericrecords_nat_box_again* out, genericrecords_error* error) { return genericrecords_gmp_again(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.bump (GenericRecords.lean:40).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_bump(genericrecords_nat_box const* arg0, genericrecords_nat_box* out, genericrecords_error* error) { return genericrecords_gmp_bump(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.firstBoxes (GenericRecords.lean:45).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_first_boxes(mpz_srcptr arg0, genericrecords_option_list_lean_generic_records_nat_box_value* out, genericrecords_error* error) { return genericrecords_gmp_first_boxes(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.orZero (GenericRecords.lean:43).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_or_zero(genericrecords_maybe_box const* arg0, mpz_ptr out, genericrecords_error* error) { return genericrecords_gmp_or_zero(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.relabel (GenericRecords.lean:48).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_relabel(genericrecords_marker_tag const* arg0, genericrecords_marker_tag* out, genericrecords_error* error) { return genericrecords_gmp_relabel(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.retag (GenericRecords.lean:47).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_retag(genericrecords_tagged_nat const* arg0, genericrecords_tagged_nat* out, genericrecords_error* error) { return genericrecords_gmp_retag(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.shout (GenericRecords.lean:41).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_shout(genericrecords_text_box const* arg0, genericrecords_text_box* out, genericrecords_error* error) { return genericrecords_gmp_shout(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.swapNamed (GenericRecords.lean:39).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_swap_named(genericrecords_word_pair const* arg0, genericrecords_word_pair* out, genericrecords_error* error) { return genericrecords_gmp_swap_named(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.total (GenericRecords.lean:44).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_total(genericrecords_list_lean_generic_records_nat_box_span const* arg0, mpz_ptr out, genericrecords_error* error) { return genericrecords_gmp_total(arg0, out, error); }
/**
 * Independent corpus contract.
 *
 * Lean: GenericRecords.unpair (GenericRecords.lean:46).
 *
 * Read the result only when the status is OK. Otherwise, check the error before the next call.
 */
static inline genericrecords_status genericrecords_unpair(genericrecords_box_pair const* arg0, mpz_ptr out, genericrecords_error* error) { return genericrecords_gmp_unpair(arg0, out, error); }
