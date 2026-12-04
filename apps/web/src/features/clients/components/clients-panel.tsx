'use client';

import type {
  AgencyMemberRole,
  Client,
  CreateClientInput,
  UpdateClientInput,
} from '@focaldrop/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Message } from '@/components/ui/message';
import { Cell, Column, Row, Table, TableBody, TableHeader } from '@/components/ui/table';
import { TextField } from '@/components/ui/text-field';
import { t } from '@/i18n/es-MX';

import { createClient, deleteClient, updateClient } from '../api';
import { ClientForm } from './client-form';

type FormMode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; client: Client };
type Feedback = { tone: 'success' | 'error'; text: string };

function matchesQuery(client: Client, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return (
    client.fullName.toLowerCase().includes(normalized) ||
    (client.email?.toLowerCase().includes(normalized) ?? false) ||
    (client.phone?.toLowerCase().includes(normalized) ?? false)
  );
}

export function ClientsPanel({
  initialClients,
  role,
}: {
  initialClients: Client[];
  role: AgencyMemberRole;
}) {
  const router = useRouter();
  const [clients, setClients] = useState<Client[]>(initialClients);
  const [search, setSearch] = useState('');
  const [formMode, setFormMode] = useState<FormMode>({ type: 'closed' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const filteredClients = clients.filter((client) => matchesQuery(client, search));
  const emptyText =
    clients.length === 0 ? t.admin.clients.empty.body : t.admin.clients.empty.noMatches;

  async function handleCreate(input: CreateClientInput): Promise<boolean> {
    setIsSubmitting(true);
    setFormError(null);
    const result = await createClient(input);
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(t.admin.clients.errors[result.errorKey]);
      return false;
    }

    setClients((current) => [result.data, ...current]);
    setFormMode({ type: 'closed' });
    setFeedback({ tone: 'success', text: t.admin.clients.status.created(result.data.fullName) });
    router.refresh();
    return true;
  }

  async function handleUpdate(id: string, input: UpdateClientInput): Promise<boolean> {
    setIsSubmitting(true);
    setFormError(null);
    const result = await updateClient(id, input);
    setIsSubmitting(false);

    if (!result.ok) {
      setFormError(t.admin.clients.errors[result.errorKey]);
      return false;
    }

    setClients((current) => current.map((client) => (client.id === id ? result.data : client)));
    setFormMode({ type: 'closed' });
    setFeedback({ tone: 'success', text: t.admin.clients.status.updated(result.data.fullName) });
    router.refresh();
    return true;
  }

  async function handleDelete(client: Client): Promise<void> {
    if (deletingId !== null) return;
    setDeletingId(client.id);
    setFeedback(null);
    const result = await deleteClient(client.id);
    setDeletingId(null);

    if (!result.ok) {
      setFeedback({ tone: 'error', text: t.admin.clients.errors[result.errorKey] });
      return;
    }

    setClients((current) => current.filter((item) => item.id !== client.id));
    if (formMode.type === 'edit' && formMode.client.id === client.id) {
      setFormMode({ type: 'closed' });
      setFormError(null);
    }
    setFeedback({ tone: 'success', text: t.admin.clients.status.deleted(client.fullName) });
    router.refresh();
  }

  return (
    <section aria-labelledby="clients-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="clients-title" className="text-page font-semibold tracking-tight text-ink">
            {t.admin.clients.title}
          </h1>
          <p className="mt-1 text-ui text-ink-muted">
            {t.admin.clients.subtitle} · {t.admin.clients.count(clients.length)}
          </p>
        </div>
        {formMode.type !== 'create' && (
          <Button
            onPress={() => {
              setFormError(null);
              setFeedback(null);
              setFormMode({ type: 'create' });
            }}
          >
            {t.admin.clients.actions.new}
          </Button>
        )}
      </div>

      {feedback && <Message tone={feedback.tone}>{feedback.text}</Message>}

      {formMode.type === 'create' && (
        <ClientForm
          key="create-client"
          mode="create"
          existingClients={clients}
          isSubmitting={isSubmitting}
          serverError={formError}
          onSubmit={handleCreate}
          onCancel={() => {
            setFormError(null);
            setFormMode({ type: 'closed' });
          }}
        />
      )}

      {formMode.type === 'edit' && (
        <ClientForm
          key={formMode.client.id}
          mode="edit"
          initialClient={formMode.client}
          existingClients={clients}
          isSubmitting={isSubmitting}
          serverError={formError}
          onSubmit={(input) => handleUpdate(formMode.client.id, input)}
          onCancel={() => {
            setFormError(null);
            setFormMode({ type: 'closed' });
          }}
        />
      )}

      {clients.length > 0 && (
        <div className="max-w-sm">
          <TextField
            label={t.admin.clients.search.label}
            value={search}
            onChange={setSearch}
            placeholder={t.admin.clients.search.placeholder}
            spellCheck={false}
          />
        </div>
      )}

      <Table aria-label={t.admin.clients.table.label}>
        <TableHeader>
          <Column isRowHeader>{t.admin.clients.table.name}</Column>
          <Column>{t.admin.clients.table.email}</Column>
          <Column>{t.admin.clients.table.phone}</Column>
          <Column>{t.admin.clients.table.notes}</Column>
          <Column align="end">{t.admin.clients.table.actions}</Column>
        </TableHeader>
        <TableBody
          items={filteredClients}
          renderEmptyState={() => (
            <div className="px-2 py-8">
              {clients.length === 0 && (
                <p className="text-body font-medium text-ink">{t.admin.clients.empty.title}</p>
              )}
              <p className="mt-1 text-ui text-ink-muted">{emptyText}</p>
            </div>
          )}
        >
          {(client) => (
            <Row id={client.id}>
              <Cell>
                <span className="font-medium wrap-anywhere text-ink">{client.fullName}</span>
              </Cell>
              <Cell>
                <span className="wrap-anywhere text-ink-muted">
                  {client.email ?? t.admin.clients.table.emptyValue}
                </span>
              </Cell>
              <Cell>
                <span className="text-ink-muted">
                  {client.phone ?? t.admin.clients.table.emptyValue}
                </span>
              </Cell>
              <Cell>
                <span className="wrap-anywhere text-ink-muted">
                  {client.notes ?? t.admin.clients.table.emptyValue}
                </span>
              </Cell>
              <Cell align="end">
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    isDisabled={deletingId === client.id}
                    onPress={() => {
                      setFormError(null);
                      setFeedback(null);
                      setFormMode({ type: 'edit', client });
                    }}
                  >
                    {t.admin.clients.actions.edit}
                  </Button>
                  {role === 'owner' && (
                    <ConfirmDialog
                      trigger={
                        deletingId === client.id
                          ? t.admin.clients.actions.deleting
                          : t.admin.clients.actions.delete
                      }
                      triggerVariant="secondary"
                      title={t.admin.clients.deleteDialog.title(client.fullName)}
                      confirmLabel={t.admin.clients.deleteDialog.confirm}
                      cancelLabel={t.admin.clients.deleteDialog.cancel}
                      tone="danger"
                      onConfirm={() => {
                        void handleDelete(client);
                      }}
                    >
                      {t.admin.clients.deleteDialog.description}
                    </ConfirmDialog>
                  )}
                </div>
              </Cell>
            </Row>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
