/** Largest file the server imports (`UPLOAD_MAX_BYTES`, WP-080); `core/tests_limits.py` keeps both values equal. */
export const UPLOAD_MAX_MB = 10
export const UPLOAD_MAX_BYTES = UPLOAD_MAX_MB * 1024 * 1024
