/// Private ERP still uses this helper after Voidcrew PR #593 removed its public caller.
/// Keep flexible names and the IC filter, while rejecting markup and control characters.
/proc/permissive_sanitize_name(value)
	if(!istext(value) || length(value) < 3 || length(value) > 3 * MAX_NAME_LEN)
		return null
	var/cleaned = trim(value, MAX_NAME_LEN)
	cleaned = reject_bad_text(cleaned, MAX_NAME_LEN, ascii_only = FALSE)
	if(!cleaned || !filter_name_ic(cleaned))
		return null
	return trim(cleaned)
