'use client';

import type { AgencyMemberRole, Client } from '@focaldrop/shared';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Message } from '@/components/ui/message';
import { Cell, Column, Row, Table, TableBody, TableHeader } from '@/components/ui/table';
import { TextField } from '@/components/ui/text-field';
import { t } from '@/i18n/es-MX';

import { deleteClientAction } from '../actions';
import { matchesClientQuery } from '../client-form.model';
import { ClientForm } from './client-form';

type FormMode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; client: Client };
type Feedback = { tone: 'success' | 'error'; text: string };

export function ClientsPanel({
  clients,
  role,
}: {
  clients: readonly Client[];
  role: AgencyMemberRole;
}) {
  const [search, setSearch] = useState('');
  const [formMode, setFormMode] = useState<FormMode>({ type: 'closed' });
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const filteredClients = clients.filter((client) => matchesClientQuery(client, search));
  const emptyText =
    clients.length === 0 ? t.admin.clients.empty.body : t.admin.clients.empty.noMatches;

  function handleSaved(client: Client, mode: 'create' | 'edit'): void {
    setFormMode({ type: 'closed' });
    setFeedback({
      tone: 'success',
      text:
        mode === 'create'
          ? t.admin.clients.status.created(client.fullName)
          : t.admin.clients.status.updated(client.fullName),
    });
  }

  async function handleDelete(client: Client): Promise<void> {
    if (deletingId !== null) return;
    setDeletingId(client.id);
    setFeedback(null);
    const result = await deleteClientAction(client.id);
    setDeletingId(null);

    if (!result.ok) {
      setFeedback({ tone: 'error', text: t.admin.clients.errors[result.errorKey] });
      return;
    }

    if (formMode.type === 'edit' && formMode.client.id === client.id) {
      setFormMode({ type: 'closed' });
    }
    setFeedback({ tone: 'success', text: t.admin.clients.status.deleted(client.fullName) });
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
          onSaved={handleSaved}
          onCancel={() => setFormMode({ type: 'closed' })}
        />
      )}

      {formMode.type === 'edit' && (
        <ClientForm
          key={formMode.client.id}
          mode="edit"
          initialClient={formMode.client}
          existingClients={clients}
          onSaved={handleSaved}
          onCancel={() => setFormMode({ type: 'closed' })}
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
