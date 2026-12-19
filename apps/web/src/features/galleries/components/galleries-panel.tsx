'use client';

import type { AgencyMemberRole, Client, Gallery } from '@focaldrop/shared';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Message } from '@/components/ui/message';
import { StatusBadge } from '@/components/ui/status-badge';
import { Cell, Column, Row, Table, TableBody, TableHeader } from '@/components/ui/table';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { t } from '@/i18n/es-MX';

import { trashGalleryAction } from '../actions';
import {
  countGalleriesByStatus,
  formatEventDate,
  galleryStatusTone,
  matchesGalleryFilters,
  type GalleryStatusFilter,
} from '../gallery-form.model';
import { GalleryForm } from './gallery-form';

type FormMode = { type: 'closed' } | { type: 'create' } | { type: 'edit'; gallery: Gallery };
type Feedback = { tone: 'success' | 'error'; text: string };

const BASE_FILTERS: readonly GalleryStatusFilter[] = [
  'all',
  'draft',
  'active',
  'pending_decision',
  'pending_deletion',
];

function filterLabel(filter: GalleryStatusFilter): string {
  if (filter === 'all') return t.admin.galleries.statusFilter.all;
  return t.admin.galleries.statuses[filter];
}

function recipientsSummary(gallery: Gallery): string {
  if (gallery.recipients.length === 0) return t.admin.galleries.table.emptyValue;
  return t.admin.galleries.table.recipientsCount(gallery.recipients.length);
}

export function GalleriesPanel({
  galleries,
  clients,
  role,
}: {
  galleries: readonly Gallery[];
  clients: readonly Client[];
  role: AgencyMemberRole;
}) {
  const [statusFilter, setStatusFilter] = useState<GalleryStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [formMode, setFormMode] = useState<FormMode>({ type: 'closed' });
  const [trashingId, setTrashingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const counts = countGalleriesByStatus(galleries);
  const filterOptions: GalleryStatusFilter[] =
    counts.deleting > 0 ? [...BASE_FILTERS, 'deleting'] : [...BASE_FILTERS];
  const filteredGalleries = galleries.filter((gallery) =>
    matchesGalleryFilters(gallery, statusFilter, search),
  );

  const emptyText =
    galleries.length === 0
      ? t.admin.galleries.empty.body
      : search.trim().length > 0
        ? t.admin.galleries.empty.noMatches
        : t.admin.galleries.empty.noStatusMatches;

  function handleSaved(gallery: Gallery, mode: 'create' | 'edit'): void {
    setFormMode({ type: 'closed' });
    setFeedback({
      tone: 'success',
      text:
        mode === 'create'
          ? t.admin.galleries.statusMessages.created(gallery.title)
          : t.admin.galleries.statusMessages.updated(gallery.title),
    });
  }

  async function handleTrash(gallery: Gallery): Promise<void> {
    if (trashingId !== null) return;
    setTrashingId(gallery.id);
    setFeedback(null);
    const result = await trashGalleryAction(gallery.id);
    setTrashingId(null);

    if (!result.ok) {
      setFeedback({ tone: 'error', text: t.admin.galleries.errors[result.errorKey] });
      return;
    }

    if (formMode.type === 'edit' && formMode.gallery.id === gallery.id) {
      setFormMode({ type: 'closed' });
    }
    setFeedback({ tone: 'success', text: t.admin.galleries.statusMessages.trashed(gallery.title) });
  }

  function renderGalleryActions(gallery: Gallery) {
    if (gallery.status !== 'draft') return null;
    return (
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          isDisabled={trashingId === gallery.id}
          onPress={() => {
            setFeedback(null);
            setFormMode({ type: 'edit', gallery });
          }}
        >
          {t.admin.galleries.actions.edit}
        </Button>
        {role === 'owner' && (
          <ConfirmDialog
            trigger={
              trashingId === gallery.id
                ? t.admin.galleries.actions.trashing
                : t.admin.galleries.actions.trash
            }
            triggerVariant="secondary"
            title={t.admin.galleries.trashDialog.title(gallery.title)}
            confirmLabel={t.admin.galleries.trashDialog.confirm}
            cancelLabel={t.admin.galleries.trashDialog.cancel}
            tone="danger"
            onConfirm={() => {
              void handleTrash(gallery);
            }}
          >
            {t.admin.galleries.trashDialog.description}
          </ConfirmDialog>
        )}
      </div>
    );
  }

  return (
    <section aria-labelledby="galleries-title" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="galleries-title" className="text-page font-semibold tracking-tight text-ink">
            {t.admin.galleries.title}
          </h1>
          <p className="mt-1 text-ui text-ink-muted">
            {t.admin.galleries.subtitle} · {t.admin.galleries.count(galleries.length)}
          </p>
        </div>
        {clients.length > 0 && formMode.type !== 'create' && (
          <Button
            onPress={() => {
              setFeedback(null);
              setFormMode({ type: 'create' });
            }}
          >
            {t.admin.galleries.actions.new}
          </Button>
        )}
      </div>

      {clients.length === 0 && (
        <Message tone="info">
          <div className="flex flex-col gap-2">
            <p className="font-semibold">{t.admin.galleries.empty.noClientsTitle}</p>
            <p>{t.admin.galleries.empty.noClientsBody}</p>
            <div>
              <TextLink href="/admin/clients">{t.admin.galleries.actions.goToClients}</TextLink>
            </div>
          </div>
        </Message>
      )}

      {feedback && <Message tone={feedback.tone}>{feedback.text}</Message>}

      {formMode.type === 'create' && clients.length > 0 && (
        <GalleryForm
          key="create-gallery"
          mode="create"
          clients={clients}
          onSaved={handleSaved}
          onCancel={() => setFormMode({ type: 'closed' })}
        />
      )}

      {formMode.type === 'edit' && (
        <GalleryForm
          key={formMode.gallery.id}
          mode="edit"
          initialGallery={formMode.gallery}
          clients={clients}
          onSaved={handleSaved}
          onCancel={() => setFormMode({ type: 'closed' })}
        />
      )}

      {galleries.length > 0 && (
        <div className="flex flex-col gap-4">
          <div
            role="group"
            aria-label={t.admin.galleries.statusFilter.label}
            className="flex flex-wrap gap-2"
          >
            {filterOptions.map((option) => {
              const selected = statusFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setStatusFilter(option)}
                  className={`min-h-10 cursor-pointer rounded-full px-3.5 text-ui font-medium transition-colors ${
                    selected
                      ? 'bg-accent text-on-accent'
                      : 'border border-line bg-surface text-ink hover:bg-raised'
                  }`}
                >
                  {filterLabel(option)} ({counts[option]})
                </button>
              );
            })}
          </div>

          <div className="max-w-sm">
            <TextField
              label={t.admin.galleries.search.label}
              value={search}
              onChange={setSearch}
              placeholder={t.admin.galleries.search.placeholder}
              spellCheck={false}
            />
          </div>
        </div>
      )}

      <div className="hidden md:block">
        <Table aria-label={t.admin.galleries.table.label}>
          <TableHeader>
            <Column isRowHeader>{t.admin.galleries.table.title}</Column>
            <Column>{t.admin.galleries.table.client}</Column>
            <Column>{t.admin.galleries.table.eventDate}</Column>
            <Column>{t.admin.galleries.table.status}</Column>
            <Column>{t.admin.galleries.table.recipients}</Column>
            <Column align="end">{t.admin.galleries.table.actions}</Column>
          </TableHeader>
          <TableBody
            items={filteredGalleries}
            renderEmptyState={() => (
              <div className="px-2 py-8">
                {galleries.length === 0 && (
                  <p className="text-body font-medium text-ink">{t.admin.galleries.empty.title}</p>
                )}
                <p className="mt-1 text-ui text-ink-muted">{emptyText}</p>
              </div>
            )}
          >
            {(gallery) => (
              <Row id={gallery.id}>
                <Cell>
                  <span className="font-medium wrap-anywhere text-ink">{gallery.title}</span>
                </Cell>
                <Cell>
                  <span className="wrap-anywhere text-ink-muted">{gallery.client.fullName}</span>
                </Cell>
                <Cell>
                  <span className="text-ink-muted">{formatEventDate(gallery.eventDate)}</span>
                </Cell>
                <Cell>
                  <StatusBadge tone={galleryStatusTone(gallery.status)}>
                    {t.admin.galleries.statuses[gallery.status]}
                  </StatusBadge>
                </Cell>
                <Cell>
                  <span className="text-ink-muted">{recipientsSummary(gallery)}</span>
                </Cell>
                <Cell align="end">{renderGalleryActions(gallery)}</Cell>
              </Row>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {filteredGalleries.length === 0 ? (
          <div className="rounded-ui border border-line bg-surface px-4 py-8">
            {galleries.length === 0 && (
              <p className="text-body font-medium text-ink">{t.admin.galleries.empty.title}</p>
            )}
            <p className="mt-1 text-ui text-ink-muted">{emptyText}</p>
          </div>
        ) : (
          filteredGalleries.map((gallery) => (
            <article
              key={gallery.id}
              className="flex flex-col gap-3 rounded-ui border border-line bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-body font-semibold wrap-anywhere text-ink">
                    {gallery.title}
                  </h2>
                  <p className="mt-0.5 text-ui wrap-anywhere text-ink-muted">
                    {gallery.client.fullName}
                  </p>
                </div>
                <StatusBadge tone={galleryStatusTone(gallery.status)}>
                  {t.admin.galleries.statuses[gallery.status]}
                </StatusBadge>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-ui">
                <div>
                  <dt className="text-caption text-ink-muted">
                    {t.admin.galleries.table.eventDate}
                  </dt>
                  <dd className="mt-0.5 text-ink">{formatEventDate(gallery.eventDate)}</dd>
                </div>
                <div>
                  <dt className="text-caption text-ink-muted">
                    {t.admin.galleries.table.recipients}
                  </dt>
                  <dd className="mt-0.5 text-ink">{recipientsSummary(gallery)}</dd>
                </div>
              </dl>
              {gallery.status === 'draft' && (
                <div className="border-t border-line pt-3">{renderGalleryActions(gallery)}</div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
