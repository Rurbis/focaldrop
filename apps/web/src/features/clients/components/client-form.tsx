'use client';

import {
  CLIENT_FULL_NAME_MAX_LENGTH,
  CLIENT_NOTES_MAX_LENGTH,
  CLIENT_PHONE_MAX_LENGTH,
  CreateClientSchema,
  UpdateClientSchema,
  type Client,
  type CreateClientInput,
  type UpdateClientInput,
} from '@focaldrop/shared';
import { useId, useState } from 'react';
import type { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Message } from '@/components/ui/message';
import { TextField } from '@/components/ui/text-field';
import { t } from '@/i18n/es-MX';

type FormField = 'fullName' | 'email' | 'phone' | 'notes';
type FieldErrors = Partial<Record<FormField | 'form', string>>;

export type ClientFormProps =
  | {
      mode: 'create';
      existingClients: readonly Client[];
      isSubmitting: boolean;
      serverError: string | null;
      onSubmit: (input: CreateClientInput) => Promise<boolean>;
      onCancel: () => void;
    }
  | {
      mode: 'edit';
      initialClient: Client;
      existingClients: readonly Client[];
      isSubmitting: boolean;
      serverError: string | null;
      onSubmit: (input: UpdateClientInput) => Promise<boolean>;
      onCancel: () => void;
    };

function normalizeDraft(value: string, lowercase = false): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return lowercase ? trimmed.toLowerCase() : trimmed;
}

function mapZodIssues(issues: readonly z.core.$ZodIssue[], fullNameValue: string): FieldErrors {
  const mapped: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (field === 'fullName') {
      mapped.fullName =
        fullNameValue.trim().length === 0
          ? t.admin.clients.validation.fullNameRequired
          : t.admin.clients.validation.fullNameTooLong;
    } else if (field === 'email') {
      mapped.email = t.admin.clients.validation.emailInvalid;
    } else if (field === 'phone') {
      mapped.phone = t.admin.clients.validation.phoneTooLong;
    } else if (field === 'notes') {
      mapped.notes = t.admin.clients.validation.notesTooLong;
    } else if (!mapped.form) {
      mapped.form = t.admin.clients.validation.noChanges;
    }
  }
  return mapped;
}

export function ClientForm(props: ClientFormProps) {
  const initial = props.mode === 'edit' ? props.initialClient : null;
  const [fullName, setFullName] = useState(initial?.fullName ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});

  const notesId = useId();
  const notesErrorId = useId();

  const normalizedEmail = normalizeDraft(email, true);
  const duplicateClients =
    normalizedEmail === null
      ? []
      : props.existingClients.filter(
          (client) => client.id !== initial?.id && client.email === normalizedEmail,
        );

  async function handleSubmit() {
    if (props.isSubmitting) return;

    if (props.mode === 'create') {
      const parsed = CreateClientSchema.safeParse({ fullName, email, phone, notes });
      if (!parsed.success) {
        setErrors(mapZodIssues(parsed.error.issues, fullName));
        return;
      }
      setErrors({});
      await props.onSubmit(parsed.data);
      return;
    }

    const patch: Record<string, string | null> = {};
    const nextFullName = fullName.trim();
    const nextEmail = normalizeDraft(email, true);
    const nextPhone = normalizeDraft(phone);
    const nextNotes = normalizeDraft(notes);

    if (nextFullName !== props.initialClient.fullName) patch.fullName = nextFullName;
    if (nextEmail !== props.initialClient.email) patch.email = nextEmail;
    if (nextPhone !== props.initialClient.phone) patch.phone = nextPhone;
    if (nextNotes !== props.initialClient.notes) patch.notes = nextNotes;

    const parsed = UpdateClientSchema.safeParse(patch);
    if (!parsed.success) {
      setErrors(mapZodIssues(parsed.error.issues, fullName));
      return;
    }
    setErrors({});
    await props.onSubmit(parsed.data);
  }

  const formError = props.serverError ?? errors.form ?? null;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
      className="flex flex-col gap-4 rounded-ui border border-line bg-surface p-5"
    >
      <h2 className="text-title font-semibold text-ink">
        {props.mode === 'create'
          ? t.admin.clients.actions.createTitle
          : t.admin.clients.actions.editTitle}
      </h2>

      {formError && <Message tone="error">{formError}</Message>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextField
          label={t.admin.clients.fields.fullName}
          name="fullName"
          value={fullName}
          onChange={setFullName}
          placeholder={t.admin.clients.fields.fullNamePlaceholder}
          maxLength={CLIENT_FULL_NAME_MAX_LENGTH}
          isRequired
          isDisabled={props.isSubmitting}
          isInvalid={Boolean(errors.fullName)}
          errorMessage={errors.fullName}
        />

        <TextField
          label={t.admin.clients.fields.email}
          name="email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder={t.admin.clients.fields.emailPlaceholder}
          spellCheck={false}
          isDisabled={props.isSubmitting}
          isInvalid={Boolean(errors.email)}
          errorMessage={errors.email}
        />
      </div>

      {duplicateClients.length > 0 && !errors.email && (
        <Message tone="info">
          {t.admin.clients.hints.duplicateEmail(
            duplicateClients.map((client) => client.fullName).join(', '),
          )}
        </Message>
      )}

      <TextField
        label={t.admin.clients.fields.phone}
        name="phone"
        type="tel"
        value={phone}
        onChange={setPhone}
        placeholder={t.admin.clients.fields.phonePlaceholder}
        maxLength={CLIENT_PHONE_MAX_LENGTH}
        spellCheck={false}
        isDisabled={props.isSubmitting}
        isInvalid={Boolean(errors.phone)}
        errorMessage={errors.phone}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={notesId} className="text-ui font-medium text-ink">
          {t.admin.clients.fields.notes}
        </label>
        <textarea
          id={notesId}
          name="notes"
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder={t.admin.clients.fields.notesPlaceholder}
          maxLength={CLIENT_NOTES_MAX_LENGTH}
          disabled={props.isSubmitting}
          aria-invalid={Boolean(errors.notes)}
          aria-describedby={errors.notes ? notesErrorId : undefined}
          className="rounded-ui border border-field bg-surface px-3.5 py-3 text-body text-ink placeholder:text-ink-muted aria-invalid:border-danger"
        />
        {errors.notes && (
          <p id={notesErrorId} role="alert" className="text-caption font-medium text-danger">
            {errors.notes}
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" isDisabled={props.isSubmitting} onPress={props.onCancel}>
          {t.admin.clients.actions.cancel}
        </Button>
        <Button
          type="submit"
          isPending={props.isSubmitting}
          pendingLabel={
            props.mode === 'create'
              ? t.admin.clients.actions.creating
              : t.admin.clients.actions.saving
          }
        >
          {props.mode === 'create' ? t.admin.clients.actions.create : t.admin.clients.actions.save}
        </Button>
      </div>
    </form>
  );
}
