import { z } from 'zod';

export const CLIENT_FULL_NAME_MAX_LENGTH = 120;
export const CLIENT_EMAIL_MAX_LENGTH = 254;
export const CLIENT_PHONE_MAX_LENGTH = 40;
export const CLIENT_NOTES_MAX_LENGTH = 2000;

export function normalizeOptionalText(value: string, lowercase?: boolean): string | null;
export function normalizeOptionalText(value: unknown, lowercase?: boolean): unknown;
export function normalizeOptionalText(value: unknown, lowercase = false): unknown {
  if (value === undefined || value === null) return value;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return lowercase ? trimmed.toLowerCase() : trimmed;
}

const OptionalEmailSchema = z.preprocess(
  (value) => normalizeOptionalText(value, true),
  z.email().max(CLIENT_EMAIL_MAX_LENGTH).nullable().optional(),
);

const optionalTrimmedText = (max: number) =>
  z.preprocess(
    (value) => normalizeOptionalText(value),
    z.string().min(1).max(max).nullable().optional(),
  );

export const ClientIdSchema = z.uuid();

/**
 * A client as exposed by `/admin/clients`. Fields are camelCase; Drizzle maps
 * them to `clients` columns and `whatsappOptInAt` stays prepared for future milestones.
 */
export const ClientSchema = z.object({
  id: z.uuid(),
  fullName: z.string().trim().min(1).max(CLIENT_FULL_NAME_MAX_LENGTH),
  email: z.email().max(CLIENT_EMAIL_MAX_LENGTH).nullable(),
  phone: z.string().trim().min(1).max(CLIENT_PHONE_MAX_LENGTH).nullable(),
  notes: z.string().trim().min(1).max(CLIENT_NOTES_MAX_LENGTH).nullable(),
  whatsappOptInAt: z.iso.datetime({ offset: true }).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const CreateClientSchema = z.object({
  fullName: z.string().trim().min(1).max(CLIENT_FULL_NAME_MAX_LENGTH),
  email: OptionalEmailSchema.transform((value) => value ?? null),
  phone: optionalTrimmedText(CLIENT_PHONE_MAX_LENGTH).transform((value) => value ?? null),
  notes: optionalTrimmedText(CLIENT_NOTES_MAX_LENGTH).transform((value) => value ?? null),
});

export const UpdateClientSchema = z
  .object({
    fullName: z.string().trim().min(1).max(CLIENT_FULL_NAME_MAX_LENGTH).optional(),
    email: OptionalEmailSchema,
    phone: optionalTrimmedText(CLIENT_PHONE_MAX_LENGTH),
    notes: optionalTrimmedText(CLIENT_NOTES_MAX_LENGTH),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided.',
  });

export const ClientListResponseSchema = z.object({
  items: z.array(ClientSchema),
});

export const DeletedClientResponseSchema = z.object({
  id: z.uuid(),
});

export type Client = z.infer<typeof ClientSchema>;
export type CreateClientInput = z.infer<typeof CreateClientSchema>;
export type UpdateClientInput = z.infer<typeof UpdateClientSchema>;
export type ClientListResponse = z.infer<typeof ClientListResponseSchema>;
export type DeletedClientResponse = z.infer<typeof DeletedClientResponseSchema>;
