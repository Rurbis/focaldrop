'use client';

import {
  CLIENT_FULL_NAME_MAX_LENGTH,
  CLIENT_NOTES_MAX_LENGTH,
  CLIENT_PHONE_MAX_LENGTH,
  type Client,
} from '@focaldrop/shared';
import { useActionState, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Message } from '@/components/ui/message';
import { TextField } from '@/components/ui/text-field';
import { t } from '@/i18n/es-MX';

import { createClientAction, updateClientAction } from '../actions';
import {
  createInitialClientFormState,
  findDuplicateEmailClients,
  type ClientFormState,
} from '../client-form.model';

export type ClientFormProps =
  | {
      mode: 'create';
      existingClients: readonly Client[];
      onSaved: (client: Client, mode: 'create' | 'edit') => void;
      onCancel: () => void;
    }
  | {
      mode: 'edit';
      initialClient: Client;
      existingClients: readonly Client[];
      onSaved: (client: Client, mode: 'create' | 'edit') => void;
      onCancel: () => void;
    };

export function ClientForm(props: ClientFormProps) {
  const initial = props.mode === 'edit' ? props.initialClient : null;
  const [email, setEmail] = useState(initial?.email ?? '');
  const [state, formAction, isPending] = useActionState(
    async (previous: ClientFormState, formData: FormData): Promise<ClientFormState> => {
      const next =
        props.mode === 'create'
          ? await createClientAction(previous, formData)
          : await updateClientAction(props.initialClient, previous, formData);
      if (next.status === 'saved') props.onSaved(next.client, next.mode);
      return next;
    },
    createInitialClientFormState(initial),
  );

  const fieldErrors = state.status === 'error' ? state.fieldErrors : {};
  const formError =
    state.status === 'error'
      ? (fieldErrors.form ??
        (state.serverErrorKey ? t.admin.clients.errors[state.serverErrorKey] : null))
      : null;
  const duplicateClients = findDuplicateEmailClients(props.existingClients, email, initial?.id);

  return (
    <form
      action={formAction}
      noValidate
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
          key={`fullName-${state.attempt}`}
          label={t.admin.clients.fields.fullName}
          name="fullName"
          defaultValue={state.values.fullName}
          placeholder={t.admin.clients.fields.fullNamePlaceholder}
          maxLength={CLIENT_FULL_NAME_MAX_LENGTH}
          isRequired
          validationBehavior="aria"
          isDisabled={isPending}
          isInvalid={Boolean(fieldErrors.fullName)}
          errorMessage={fieldErrors.fullName}
        />
        <TextField
          label={t.admin.clients.fields.email}
          name="email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder={t.admin.clients.fields.emailPlaceholder}
          spellCheck={false}
          validationBehavior="aria"
          isDisabled={isPending}
          isInvalid={Boolean(fieldErrors.email)}
          errorMessage={fieldErrors.email}
        />
      </div>

      {duplicateClients.length > 0 && !fieldErrors.email && (
        <Message tone="info">
          {t.admin.clients.hints.duplicateEmail(
            duplicateClients.map((client) => client.fullName).join(', '),
          )}
        </Message>
      )}

      <TextField
        key={`phone-${state.attempt}`}
        label={t.admin.clients.fields.phone}
        name="phone"
        type="tel"
        defaultValue={state.values.phone}
        placeholder={t.admin.clients.fields.phonePlaceholder}
        maxLength={CLIENT_PHONE_MAX_LENGTH}
        spellCheck={false}
        validationBehavior="aria"
        isDisabled={isPending}
        isInvalid={Boolean(fieldErrors.phone)}
        errorMessage={fieldErrors.phone}
      />

      <TextField
        key={`notes-${state.attempt}`}
        label={t.admin.clients.fields.notes}
        name="notes"
        multiline
        rows={3}
        defaultValue={state.values.notes}
        placeholder={t.admin.clients.fields.notesPlaceholder}
        maxLength={CLIENT_NOTES_MAX_LENGTH}
        validationBehavior="aria"
        isDisabled={isPending}
        isInvalid={Boolean(fieldErrors.notes)}
        errorMessage={fieldErrors.notes}
      />

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" isDisabled={isPending} onPress={props.onCancel}>
          {t.admin.clients.actions.cancel}
        </Button>
        <Button
          type="submit"
          isPending={isPending}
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
