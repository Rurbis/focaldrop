import {
  CreateGallerySchema,
  GALLERY_STATUSES,
  normalizeOptionalText,
  UpdateGallerySchema,
  type CreateGalleryInput,
  type Gallery,
  type GalleryStatus,
  type UpdateGalleryInput,
} from '@focaldrop/shared';
import type { z } from 'zod';

import type { StatusTone } from '@/components/ui/status-badge';
import { t } from '@/i18n/es-MX';

export interface GalleryRecipientDraft {
  name: string;
  email: string;
}

export interface GalleryDraftValues {
  clientId: string;
  title: string;
  eventDate: string;
  recipients: GalleryRecipientDraft[];
}

export type GalleryRecipientRowErrors = {
  name?: string;
  email?: string;
};

export interface GalleryFieldErrors {
  clientId?: string;
  title?: string;
  eventDate?: string;
  recipients?: string;
  recipientRows?: Record<number, GalleryRecipientRowErrors>;
  form?: string;
}

export type GalleryMutationErrorKey =
  | 'invalid'
  | 'sessionEnded'
  | 'forbidden'
  | 'notFound'
  | 'clientNotFound'
  | 'notDraft'
  | 'unexpected';

export type GalleryMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errorKey: GalleryMutationErrorKey;
      status: number | null;
      code: string | null;
    };

export type GalleryFormState =
  | { status: 'idle'; values: GalleryDraftValues; attempt: number }
  | {
      status: 'error';
      values: GalleryDraftValues;
      attempt: number;
      fieldErrors: GalleryFieldErrors;
      serverErrorKey?: GalleryMutationErrorKey;
    }
  | {
      status: 'saved';
      values: GalleryDraftValues;
      attempt: number;
      gallery: Gallery;
      mode: 'create' | 'edit';
    };

export type GalleryStatusFilter = 'all' | GalleryStatus;

const eventDateFormatter = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function createInitialGalleryFormState(
  gallery: Gallery | null,
  defaultClientId = '',
): GalleryFormState {
  return { status: 'idle', values: draftFromGallery(gallery, defaultClientId), attempt: 0 };
}

export function draftFromGallery(
  gallery: Gallery | null,
  defaultClientId = '',
): GalleryDraftValues {
  return {
    clientId: gallery?.clientId ?? defaultClientId,
    title: gallery?.title ?? '',
    eventDate: gallery?.eventDate ?? '',
    recipients:
      gallery?.recipients.map((recipient) => ({
        name: recipient.name ?? '',
        email: recipient.email,
      })) ?? [],
  };
}

function readFormText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

function parseRecipientsJson(raw: string): GalleryRecipientDraft[] {
  if (!raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const items: unknown[] = parsed;
  const rows: GalleryRecipientDraft[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name : '';
    const email = typeof record.email === 'string' ? record.email : '';
    // Blank placeholder rows left empty by the user are ignored instead of blocking save.
    if (name.trim().length === 0 && email.trim().length === 0) continue;
    rows.push({ name, email });
  }
  return rows;
}

export function draftFromFormData(formData: FormData): GalleryDraftValues {
  return {
    clientId: readFormText(formData, 'clientId'),
    title: readFormText(formData, 'title'),
    eventDate: readFormText(formData, 'eventDate'),
    recipients: parseRecipientsJson(readFormText(formData, 'recipientsJson')),
  };
}

function normalizeRecipientsForComparison(recipients: readonly GalleryRecipientDraft[]) {
  return recipients
    .map((recipient) => ({
      name: normalizeOptionalText(recipient.name) ?? null,
      email: normalizeOptionalText(recipient.email, true) ?? '',
    }))
    .sort((a, b) => (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
}

function recipientsChanged(
  initial: Gallery['recipients'],
  draft: readonly GalleryRecipientDraft[],
): boolean {
  if (initial.length !== draft.length) return true;
  const current = normalizeRecipientsForComparison(
    initial.map((recipient) => ({ name: recipient.name ?? '', email: recipient.email })),
  );
  const next = normalizeRecipientsForComparison(draft);
  return current.some(
    (item, index) => item.email !== next[index]?.email || item.name !== next[index]?.name,
  );
}

export function buildGalleryUpdatePatch(
  initial: Gallery,
  draft: GalleryDraftValues,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const nextClientId = draft.clientId.trim();
  const nextTitle = draft.title.trim();
  const nextEventDate = normalizeOptionalText(draft.eventDate);

  if (nextClientId !== initial.clientId) patch.clientId = nextClientId;
  if (nextTitle !== initial.title) patch.title = nextTitle;
  if (nextEventDate !== initial.eventDate) patch.eventDate = nextEventDate;
  if (recipientsChanged(initial.recipients, draft.recipients)) patch.recipients = draft.recipients;
  return patch;
}

function setRowError(
  mapped: GalleryFieldErrors,
  index: number,
  field: keyof GalleryRecipientRowErrors,
  message: string,
): void {
  const rows = mapped.recipientRows ?? {};
  rows[index] = { ...rows[index], [field]: message };
  mapped.recipientRows = rows;
}

export function mapGalleryZodIssues(issues: readonly z.core.$ZodIssue[]): GalleryFieldErrors {
  const mapped: GalleryFieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (field === 'clientId') {
      mapped.clientId = t.admin.galleries.validation.clientRequired;
    } else if (field === 'title') {
      mapped.title =
        issue.code === 'too_small'
          ? t.admin.galleries.validation.titleRequired
          : t.admin.galleries.validation.titleTooLong;
    } else if (field === 'eventDate') {
      mapped.eventDate = t.admin.galleries.validation.eventDateInvalid;
    } else if (field === 'recipients') {
      if (issue.path.length === 1) {
        if (issue.code === 'too_big') {
          mapped.recipients = t.admin.galleries.validation.recipientsTooMany;
        } else if (issue.code === 'custom') {
          mapped.recipients = t.admin.galleries.validation.recipientDuplicate;
        } else if (!mapped.recipients) {
          mapped.recipients = t.admin.galleries.errors.invalid;
        }
      } else if (typeof issue.path[1] === 'number') {
        const index = issue.path[1];
        const subField = issue.path[2];
        if (subField === 'name') {
          setRowError(mapped, index, 'name', t.admin.galleries.validation.recipientNameTooLong);
        } else if (subField === 'email') {
          setRowError(mapped, index, 'email', t.admin.galleries.validation.recipientEmailInvalid);
        } else if (!mapped.recipients) {
          mapped.recipients = t.admin.galleries.errors.invalid;
        }
      }
    } else if (issue.path.length === 0 && issue.code === 'custom' && !mapped.form) {
      mapped.form = t.admin.galleries.validation.noChanges;
    } else if (!mapped.form) {
      mapped.form = t.admin.galleries.errors.invalid;
    }
  }
  return mapped;
}

export function parseCreateGalleryDraft(
  draft: GalleryDraftValues,
): { ok: true; data: CreateGalleryInput } | { ok: false; fieldErrors: GalleryFieldErrors } {
  const parsed = CreateGallerySchema.safeParse(draft);
  if (!parsed.success) return { ok: false, fieldErrors: mapGalleryZodIssues(parsed.error.issues) };
  return { ok: true, data: parsed.data };
}

export function parseUpdateGalleryDraft(
  initial: Gallery,
  draft: GalleryDraftValues,
): { ok: true; data: UpdateGalleryInput } | { ok: false; fieldErrors: GalleryFieldErrors } {
  const parsed = UpdateGallerySchema.safeParse(buildGalleryUpdatePatch(initial, draft));
  if (!parsed.success) return { ok: false, fieldErrors: mapGalleryZodIssues(parsed.error.issues) };
  return { ok: true, data: parsed.data };
}

export function readGalleryErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('code' in payload)) return null;
  return typeof payload.code === 'string' ? payload.code : null;
}

export function mapGalleryHttpError(status: number, code: string | null): GalleryMutationErrorKey {
  if (status === 400) return 'invalid';
  if (status === 401) return 'sessionEnded';
  if (status === 403) return 'forbidden';
  if (status === 404 && code === 'CLIENT_NOT_FOUND') return 'clientNotFound';
  if (status === 404) return 'notFound';
  if (status === 409 && code === 'GALLERY_NOT_DRAFT') return 'notDraft';
  return 'unexpected';
}

export function matchesGalleryFilters(
  gallery: Gallery,
  statusFilter: GalleryStatusFilter,
  query: string,
): boolean {
  if (statusFilter !== 'all' && gallery.status !== statusFilter) return false;
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  if (gallery.title.toLowerCase().includes(normalized)) return true;
  if (gallery.client.fullName.toLowerCase().includes(normalized)) return true;
  return gallery.recipients.some(
    (recipient) =>
      recipient.email.toLowerCase().includes(normalized) ||
      (recipient.name?.toLowerCase().includes(normalized) ?? false),
  );
}

export function countGalleriesByStatus(
  galleries: readonly Gallery[],
): Record<GalleryStatusFilter, number> {
  const counts: Record<GalleryStatusFilter, number> = {
    all: galleries.length,
    draft: 0,
    active: 0,
    pending_decision: 0,
    pending_deletion: 0,
    deleting: 0,
  };
  for (const status of GALLERY_STATUSES) counts[status] = 0;
  for (const gallery of galleries) {
    counts[gallery.status] += 1;
  }
  return counts;
}

export function formatEventDate(eventDate: string | null): string {
  if (!eventDate) return t.admin.galleries.table.emptyValue;
  const parsed = new Date(`${eventDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return eventDate;
  return eventDateFormatter.format(parsed);
}

const STATUS_TONES: Record<GalleryStatus, StatusTone> = {
  draft: 'neutral',
  active: 'success',
  pending_decision: 'warning',
  pending_deletion: 'danger',
  deleting: 'muted',
};

export function galleryStatusTone(status: GalleryStatus): StatusTone {
  return STATUS_TONES[status];
}
