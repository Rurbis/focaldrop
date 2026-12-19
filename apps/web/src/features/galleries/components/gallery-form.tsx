'use client';

import {
  GALLERY_MAX_RECIPIENTS,
  GALLERY_RECIPIENT_NAME_MAX_LENGTH,
  GALLERY_TITLE_MAX_LENGTH,
  type Client,
  type Gallery,
} from '@focaldrop/shared';
import { useActionState, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Message } from '@/components/ui/message';
import { TextField } from '@/components/ui/text-field';
import { t } from '@/i18n/es-MX';

import { createGalleryAction, updateGalleryAction } from '../actions';
import {
  createInitialGalleryFormState,
  type GalleryFormState,
  type GalleryRecipientDraft,
} from '../gallery-form.model';

interface RecipientRow extends GalleryRecipientDraft {
  key: string;
}

export type GalleryFormProps =
  | {
      mode: 'create';
      clients: readonly Client[];
      onSaved: (gallery: Gallery, mode: 'create' | 'edit') => void;
      onCancel: () => void;
    }
  | {
      mode: 'edit';
      initialGallery: Gallery;
      clients: readonly Client[];
      onSaved: (gallery: Gallery, mode: 'create' | 'edit') => void;
      onCancel: () => void;
    };

function buildInitialRows(initial: Gallery | null): RecipientRow[] {
  return (initial?.recipients ?? []).map((recipient) => ({
    key: recipient.id,
    name: recipient.name ?? '',
    email: recipient.email,
  }));
}

export function GalleryForm(props: GalleryFormProps) {
  const initial = props.mode === 'edit' ? props.initialGallery : null;
  const defaultClientId =
    initial?.clientId ?? (props.clients.length === 1 ? (props.clients[0]?.id ?? '') : '');
  const clientSelectId = useId();
  const clientErrorId = useId();
  const [clientId, setClientId] = useState(defaultClientId);
  const [recipients, setRecipients] = useState<RecipientRow[]>(() => buildInitialRows(initial));

  const [state, formAction, isPending] = useActionState(
    async (previous: GalleryFormState, formData: FormData): Promise<GalleryFormState> => {
      const next =
        props.mode === 'create'
          ? await createGalleryAction(previous, formData)
          : await updateGalleryAction(props.initialGallery, previous, formData);
      if (next.status === 'saved') props.onSaved(next.gallery, next.mode);
      return next;
    },
    createInitialGalleryFormState(initial, defaultClientId),
  );

  const fieldErrors = state.status === 'error' ? state.fieldErrors : {};
  const formError =
    state.status === 'error'
      ? (fieldErrors.form ??
        (state.serverErrorKey ? t.admin.galleries.errors[state.serverErrorKey] : null))
      : null;

  const selectedClient = props.clients.find((client) => client.id === clientId);
  const clientEmail = selectedClient?.email ?? null;
  const hasClientEmail =
    clientEmail !== null &&
    recipients.some((row) => row.email.trim().toLowerCase() === clientEmail);
  const serializedRecipients = JSON.stringify(
    recipients.map(({ name, email }) => ({ name, email })),
  );

  // Align Zod row error indices with `draftFromFormData`, which omits completely blank rows.
  let submittedRowIndex = 0;
  const submittedIndices = recipients.map((row) =>
    row.name.trim().length > 0 || row.email.trim().length > 0 ? submittedRowIndex++ : -1,
  );

  function addRecipient(name = '', email = ''): void {
    if (recipients.length >= GALLERY_MAX_RECIPIENTS) return;
    setRecipients((current) => [...current, { key: crypto.randomUUID(), name, email }]);
  }

  function updateRecipient(key: string, field: keyof GalleryRecipientDraft, value: string): void {
    setRecipients((current) =>
      current.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  function removeRecipient(key: string): void {
    setRecipients((current) => current.filter((row) => row.key !== key));
  }

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-5 rounded-ui border border-line bg-surface p-5"
    >
      <h2 className="text-title font-semibold text-ink">
        {props.mode === 'create'
          ? t.admin.galleries.actions.createTitle
          : t.admin.galleries.actions.editTitle}
      </h2>

      {formError && <Message tone="error">{formError}</Message>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={clientSelectId} className="text-ui font-medium">
            {t.admin.galleries.fields.client}
          </label>
          <select
            id={clientSelectId}
            name="clientId"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            disabled={isPending}
            required
            aria-invalid={Boolean(fieldErrors.clientId)}
            aria-describedby={fieldErrors.clientId ? clientErrorId : undefined}
            className="min-h-11 rounded-ui border border-field bg-surface px-3.5 py-2.5 text-body text-ink aria-invalid:border-danger disabled:cursor-not-allowed disabled:opacity-60"
          >
            <option value="">{t.admin.galleries.fields.clientPlaceholder}</option>
            {props.clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.fullName}
              </option>
            ))}
          </select>
          {fieldErrors.clientId && (
            <p id={clientErrorId} className="text-caption font-medium text-danger">
              {fieldErrors.clientId}
            </p>
          )}
        </div>

        <TextField
          key={`title-${state.attempt}`}
          label={t.admin.galleries.fields.title}
          name="title"
          defaultValue={state.values.title}
          placeholder={t.admin.galleries.fields.titlePlaceholder}
          maxLength={GALLERY_TITLE_MAX_LENGTH}
          isRequired
          validationBehavior="aria"
          isDisabled={isPending}
          isInvalid={Boolean(fieldErrors.title)}
          errorMessage={fieldErrors.title}
        />
      </div>

      <div className="max-w-xs">
        <TextField
          key={`eventDate-${state.attempt}`}
          label={t.admin.galleries.fields.eventDate}
          description={t.admin.galleries.fields.eventDateDescription}
          name="eventDate"
          type="date"
          defaultValue={state.values.eventDate}
          validationBehavior="aria"
          isDisabled={isPending}
          isInvalid={Boolean(fieldErrors.eventDate)}
          errorMessage={fieldErrors.eventDate}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-ui border border-line bg-raised/30 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-ui font-medium text-ink">{t.admin.galleries.fields.recipients}</p>
            <p className="mt-0.5 text-caption text-ink-muted">
              {t.admin.galleries.fields.recipientsDescription}
            </p>
          </div>
          {clientEmail && !hasClientEmail && recipients.length < GALLERY_MAX_RECIPIENTS && (
            <Button
              variant="secondary"
              size="sm"
              isDisabled={isPending}
              onPress={() => addRecipient(selectedClient?.fullName ?? '', clientEmail)}
            >
              {t.admin.galleries.actions.addClientEmail(clientEmail)}
            </Button>
          )}
        </div>

        {fieldErrors.recipients && <Message tone="error">{fieldErrors.recipients}</Message>}

        <input type="hidden" name="recipientsJson" value={serializedRecipients} />

        {recipients.length > 0 && (
          <ul className="flex flex-col gap-3">
            {recipients.map((recipient, index) => {
              const submittedIndex = submittedIndices[index] ?? -1;
              const rowError =
                submittedIndex >= 0 ? fieldErrors.recipientRows?.[submittedIndex] : undefined;
              return (
                <li
                  key={recipient.key}
                  className="grid grid-cols-1 items-start gap-3 rounded-ui border border-line bg-surface p-3 md:grid-cols-[1fr_1fr_auto]"
                >
                  <TextField
                    label={t.admin.galleries.fields.recipientName}
                    value={recipient.name}
                    onChange={(value) => updateRecipient(recipient.key, 'name', value)}
                    placeholder={t.admin.galleries.fields.recipientNamePlaceholder}
                    maxLength={GALLERY_RECIPIENT_NAME_MAX_LENGTH}
                    validationBehavior="aria"
                    isDisabled={isPending}
                    isInvalid={Boolean(rowError?.name)}
                    errorMessage={rowError?.name}
                  />
                  <TextField
                    label={t.admin.galleries.fields.recipientEmail}
                    type="email"
                    value={recipient.email}
                    onChange={(value) => updateRecipient(recipient.key, 'email', value)}
                    placeholder={t.admin.galleries.fields.recipientEmailPlaceholder}
                    spellCheck={false}
                    isRequired
                    validationBehavior="aria"
                    isDisabled={isPending}
                    isInvalid={Boolean(rowError?.email)}
                    errorMessage={rowError?.email}
                  />
                  <div className="md:pt-7">
                    <Button
                      variant="secondary"
                      size="sm"
                      isDisabled={isPending}
                      onPress={() => removeRecipient(recipient.key)}
                    >
                      {t.admin.galleries.actions.removeRecipient}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div>
          <Button
            variant="secondary"
            size="sm"
            isDisabled={isPending || recipients.length >= GALLERY_MAX_RECIPIENTS}
            onPress={() => addRecipient()}
          >
            {t.admin.galleries.actions.addRecipient}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" isDisabled={isPending} onPress={props.onCancel}>
          {t.admin.galleries.actions.cancel}
        </Button>
        <Button
          type="submit"
          isPending={isPending}
          pendingLabel={
            props.mode === 'create'
              ? t.admin.galleries.actions.creating
              : t.admin.galleries.actions.saving
          }
        >
          {props.mode === 'create'
            ? t.admin.galleries.actions.create
            : t.admin.galleries.actions.save}
        </Button>
      </div>
    </form>
  );
}
