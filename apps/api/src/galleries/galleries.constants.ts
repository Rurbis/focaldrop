export const GALLERY_ERROR_CODES = {
  CLIENT_NOT_FOUND: 'CLIENT_NOT_FOUND',
  NOT_DRAFT: 'GALLERY_NOT_DRAFT',
  NOT_FOUND: 'GALLERY_NOT_FOUND',
} as const;

/** Days a trashed gallery remains recoverable before automated purge (D14, D48). */
export const GALLERY_TRASH_RETENTION_DAYS = 7;
