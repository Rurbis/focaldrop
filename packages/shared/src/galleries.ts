import { z } from 'zod';

import { CLIENT_FULL_NAME_MAX_LENGTH, ClientIdSchema, normalizeOptionalText } from './clients.js';

export const GALLERY_STATUSES = [
  'draft',
  'active',
  'pending_decision',
  'pending_deletion',
  'deleting',
] as const;

export const GALLERY_TITLE_MAX_LENGTH = 120;
export const GALLERY_RECIPIENT_NAME_MAX_LENGTH = 120;
export const GALLERY_RECIPIENT_EMAIL_MAX_LENGTH = 254;
export const GALLERY_MAX_RECIPIENTS = 50;

export const GalleryStatusSchema = z.enum(GALLERY_STATUSES);
export const GalleryIdSchema = z.uuid();

const OptionalEventDateSchema = z.preprocess(
  (value) => normalizeOptionalText(value),
  z.iso.date().nullable().optional(),
);

const OptionalRecipientNameSchema = z
  .preprocess(
    (value) => normalizeOptionalText(value),
    z.string().min(1).max(GALLERY_RECIPIENT_NAME_MAX_LENGTH).nullable().optional(),
  )
  .transform((value) => value ?? null);

const RecipientEmailSchema = z.preprocess(
  (value) => normalizeOptionalText(value, true),
  z.email().max(GALLERY_RECIPIENT_EMAIL_MAX_LENGTH),
);

export const GalleryRecipientInputSchema = z.object({
  name: OptionalRecipientNameSchema,
  email: RecipientEmailSchema,
});

function hasUniqueRecipientEmails(recipients: readonly { email: string }[]): boolean {
  const seen = new Set<string>();
  for (const recipient of recipients) {
    if (seen.has(recipient.email)) return false;
    seen.add(recipient.email);
  }
  return true;
}

export const GalleryRecipientsInputSchema = z
  .array(GalleryRecipientInputSchema)
  .max(GALLERY_MAX_RECIPIENTS)
  .refine(hasUniqueRecipientEmails, {
    message: 'Recipient emails must be unique.',
  });

export const GalleryRecipientSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(GALLERY_RECIPIENT_NAME_MAX_LENGTH).nullable(),
  email: z.email().max(GALLERY_RECIPIENT_EMAIL_MAX_LENGTH),
});

export const GalleryClientSummarySchema = z.object({
  id: z.uuid(),
  fullName: z.string().trim().min(1).max(CLIENT_FULL_NAME_MAX_LENGTH),
});

/**
 * A gallery as exposed by `/admin/galleries`. Dates travel as ISO 8601 strings
 * except `eventDate`, which is a calendar date (`YYYY-MM-DD`) matching `date` in Postgres.
 */
export const GallerySchema = z.object({
  id: z.uuid(),
  clientId: z.uuid(),
  client: GalleryClientSummarySchema,
  title: z.string().trim().min(1).max(GALLERY_TITLE_MAX_LENGTH),
  eventDate: z.iso.date().nullable(),
  status: GalleryStatusSchema,
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  decisionDeadlineAt: z.iso.datetime({ offset: true }).nullable(),
  purgeAfter: z.iso.datetime({ offset: true }).nullable(),
  firstViewedAt: z.iso.datetime({ offset: true }).nullable(),
  coverFileId: z.uuid().nullable(),
  fileCount: z.int().min(0),
  totalBytes: z.int().min(0),
  downloadedFileCount: z.int().min(0),
  downloadCount: z.int().min(0),
  recipients: z.array(GalleryRecipientSchema),
  createdBy: z.uuid().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const CreateGallerySchema = z.object({
  clientId: ClientIdSchema,
  title: z.string().trim().min(1).max(GALLERY_TITLE_MAX_LENGTH),
  eventDate: OptionalEventDateSchema.transform((value) => value ?? null),
  recipients: GalleryRecipientsInputSchema.optional().transform((value) => value ?? []),
});

export const UpdateGallerySchema = z
  .object({
    clientId: ClientIdSchema.optional(),
    title: z.string().trim().min(1).max(GALLERY_TITLE_MAX_LENGTH).optional(),
    eventDate: OptionalEventDateSchema,
    recipients: GalleryRecipientsInputSchema.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

export const GalleryListQuerySchema = z.object({
  status: GalleryStatusSchema.optional(),
});

export const GalleryListResponseSchema = z.object({
  items: z.array(GallerySchema),
});

export type GalleryStatus = z.infer<typeof GalleryStatusSchema>;
export type GalleryRecipientInput = z.infer<typeof GalleryRecipientInputSchema>;
export type GalleryRecipient = z.infer<typeof GalleryRecipientSchema>;
export type GalleryClientSummary = z.infer<typeof GalleryClientSummarySchema>;
export type Gallery = z.infer<typeof GallerySchema>;
export type CreateGalleryInput = z.infer<typeof CreateGallerySchema>;
export type UpdateGalleryInput = z.infer<typeof UpdateGallerySchema>;
export type GalleryListQuery = z.infer<typeof GalleryListQuerySchema>;
export type GalleryListResponse = z.infer<typeof GalleryListResponseSchema>;
