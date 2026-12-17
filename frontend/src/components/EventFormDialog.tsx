import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import {
  EVENT_CATEGORIES,
  type EventCategory,
  type EventDetailsInput,
  type EventInput,
  type EventItem,
  type EventUpdate,
} from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { toIsoFromLocalInput, toLocalInputValue } from '../lib/format';
import { errorMessage, FieldMessage, FormError } from './FormError';
import { Modal } from './Modal';

/** Same limit as the API. */
export const MAX_TICKET_TYPES = 6;

interface EventFormDialogProps {
  /** The event being edited; omit to create a new one. */
  event?: EventItem;
  onCreate?: (input: EventInput) => Promise<void>;
  onUpdate?: (id: number, changes: EventUpdate) => Promise<void>;
  onClose: () => void;
}

/** One row of the ticket types editor. Rows with an `id` already exist: their seats change via "Add seats". */
interface TicketTypeRow {
  key: number;
  id?: number;
  name: string;
  price: string;
  seats: string;
  /** Seats left, for existing types. */
  seatsLeft?: number;
}

let nextRowKey = 0;
const newRow = (name = ''): TicketTypeRow => ({ key: (nextRowKey += 1), name, price: '', seats: '' });

interface FormValues {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  endsAt: string;
  city: string;
  imageUrl: string;
  description: string;
}

/** Field errors, keyed by field name or e.g. "ticketTypes.1.price" for a ticket type row. */
type FormErrors = Partial<Record<string, string>>;

function initialValues(event?: EventItem): FormValues {
  return {
    code: event?.code ?? '',
    name: event?.name ?? '',
    venue: event?.venue ?? '',
    category: event?.category ?? 'concert',
    startsAt: event ? toLocalInputValue(event.startsAt) : '',
    endsAt: event?.endsAt ? toLocalInputValue(event.endsAt) : '',
    city: event?.city ?? '',
    imageUrl: event?.imageUrl ?? '',
    description: event?.description ?? '',
  };
}

function initialRows(event?: EventItem): TicketTypeRow[] {
  if (!event) return [newRow('General')];
  return event.ticketTypes.map((type) => ({
    key: (nextRowKey += 1),
    id: type.id,
    name: type.name,
    price: String(type.price),
    seats: '',
    seatsLeft: type.seatsAvailable,
  }));
}

function validateRows(rows: TicketTypeRow[]): FormErrors {
  const errors: FormErrors = {};
  const seen = new Set<string>();
  rows.forEach((row, index) => {
    const name = row.name.trim().toLowerCase();
    if (!name) errors[`ticketTypes.${index}.name`] = 'Name the ticket type';
    else if (seen.has(name)) errors[`ticketTypes.${index}.name`] = 'Use a different name';
    seen.add(name);
    const price = Number(row.price);
    if (row.price.trim() === '' || !Number.isFinite(price) || price < 0) {
      errors[`ticketTypes.${index}.price`] = 'Enter a price of 0 or more';
    }
    if (row.id === undefined) {
      const seats = Number(row.seats);
      if (row.seats.trim() === '' || !Number.isInteger(seats) || seats < 0) {
        errors[`ticketTypes.${index}.seatsAvailable`] = 'Enter a whole number of seats';
      }
    }
  });
  return errors;
}

/** Quick client-side checks; the API re-validates everything and its messages are shown too. */
function validate(values: FormValues, rows: TicketTypeRow[]): FormErrors {
  const errors: FormErrors = {};
  if (!/^[A-Za-z0-9-]{2,30}$/.test(values.code.trim())) {
    errors.code = 'Use 2-30 letters, numbers or hyphens';
  }
  if (!values.name.trim()) errors.name = 'Name is required';
  if (!values.venue.trim()) errors.venue = 'Venue is required';
  if (!values.startsAt) errors.startsAt = 'Choose a date and time';
  else if (new Date(values.startsAt) <= new Date()) errors.startsAt = 'The event must start in the future';
  if (values.endsAt && values.startsAt && new Date(values.endsAt) <= new Date(values.startsAt)) {
    errors.endsAt = 'The event must end after it starts';
  }
  if (values.imageUrl.trim() && !/^https?:\/\/\S+$/i.test(values.imageUrl.trim())) {
    errors.imageUrl = 'Use a web address starting with http:// or https://';
  }
  return { ...errors, ...validateRows(rows) };
}

/**
 * Create or edit an event and its ticket types (e.g. General / VIP), each with a price and seats.
 * Seats are set when a type is created; afterwards use "Add seats".
 */
export function EventFormDialog({ event, onCreate, onUpdate, onClose }: EventFormDialogProps) {
  const isCreate = !event;
  const [values, setValues] = useState<FormValues>(() => initialValues(event));
  const [rows, setRows] = useState<TicketTypeRow[]>(() => initialRows(event));
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set =
    (field: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((current) => ({ ...current, [field]: e.target.value }));

  const setRow = (key: number, field: 'name' | 'price' | 'seats') => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: e.target.value } : row)));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    const found = validate(values, rows);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const details: EventDetailsInput = {
      code: values.code.trim(),
      name: values.name.trim(),
      venue: values.venue.trim(),
      category: values.category,
      startsAt: toIsoFromLocalInput(values.startsAt),
      // Blank optional details are sent as null, which also clears them on an edit.
      endsAt: values.endsAt ? toIsoFromLocalInput(values.endsAt) : null,
      city: values.city.trim() || null,
      imageUrl: values.imageUrl.trim() || null,
      description: values.description.trim() || null,
    };

    setSubmitting(true);
    try {
      if (event) {
        await onUpdate?.(event.id, {
          ...details,
          ticketTypes: rows.map((row) =>
            row.id !== undefined
              ? { id: row.id, name: row.name.trim(), price: Number(row.price) }
              : { name: row.name.trim(), price: Number(row.price), seatsAvailable: Number(row.seats) },
          ),
        });
      } else {
        await onCreate?.({
          ...details,
          ticketTypes: rows.map((row) => ({
            name: row.name.trim(),
            price: Number(row.price),
            seatsAvailable: Number(row.seats),
          })),
        });
      }
    } catch (caught) {
      if (caught instanceof ApiError && caught.details) {
        setErrors(Object.fromEntries(caught.details.map((d) => [d.field, d.message])) as FormErrors);
      }
      setServerError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  const field = (id: keyof FormValues) => ({
    id: `event-${id}`,
    'aria-invalid': Boolean(errors[id]),
    'aria-describedby': `event-${id}-error`,
  });

  return (
    <Modal title={isCreate ? 'New event' : 'Edit event'} eyebrow="Admin" onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormError message={serverError} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="event-name" className="label">
              Name
            </label>
            <input {...field('name')} className="input" value={values.name} onChange={set('name')} placeholder="Sunset Sound Festival" />
            <FieldMessage id="event-name-error" message={errors.name} />
          </div>

          <div>
            <label htmlFor="event-code" className="label">
              Event code
            </label>
            <input
              {...field('code')}
              className="input uppercase"
              value={values.code}
              onChange={set('code')}
              placeholder="SUNSET-2030"
            />
            <FieldMessage id="event-code-error" message={errors.code} />
          </div>

          <div>
            <label htmlFor="event-category" className="label">
              Category
            </label>
            <select {...field('category')} className="input" value={values.category} onChange={set('category')}>
              {EVENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_STYLES[category].label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="event-venue" className="label">
              Venue
            </label>
            <input {...field('venue')} className="input" value={values.venue} onChange={set('venue')} placeholder="Juhu Beach Grounds, Mumbai" />
            <FieldMessage id="event-venue-error" message={errors.venue} />
          </div>

          <div>
            <label htmlFor="event-city" className="label">
              City <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <input {...field('city')} className="input" value={values.city} onChange={set('city')} placeholder="Mumbai" />
          </div>

          <div>
            <label htmlFor="event-startsAt" className="label">
              Date and time
            </label>
            <input {...field('startsAt')} type="datetime-local" className="input" value={values.startsAt} onChange={set('startsAt')} />
            <FieldMessage id="event-startsAt-error" message={errors.startsAt} />
          </div>

          <div>
            <label htmlFor="event-endsAt" className="label">
              Ends <span className="font-normal text-ink-400">(optional)</span>
            </label>
            <input {...field('endsAt')} type="datetime-local" className="input" value={values.endsAt} onChange={set('endsAt')} />
            <FieldMessage id="event-endsAt-error" message={errors.endsAt} />
          </div>

        </div>

        <fieldset className="rounded-2xl border border-paper-200 p-4">
          <legend className="px-1 text-sm font-semibold text-ink-900">Ticket types</legend>
          <p className="mb-3 text-xs text-ink-500">
            Each type has its own price and seats, e.g. General and VIP. Customers pick one when booking.
          </p>
          <div className="space-y-3">
            {rows.map((row, index) => {
              const n = index + 1;
              const error = (part: string) => errors[`ticketTypes.${index}.${part}`];
              return (
                <div key={row.key} className="grid grid-cols-[1fr_7rem_6.5rem_auto] items-start gap-2">
                  <div>
                    <label htmlFor={`type-${row.key}-name`} className="sr-only">
                      Ticket type {n} name
                    </label>
                    <input
                      id={`type-${row.key}-name`}
                      className="input"
                      value={row.name}
                      onChange={setRow(row.key, 'name')}
                      placeholder={index === 0 ? 'General' : 'VIP'}
                      maxLength={40}
                      aria-invalid={Boolean(error('name'))}
                    />
                    <FieldMessage id={`type-${row.key}-name-error`} message={error('name')} />
                  </div>
                  <div>
                    <label htmlFor={`type-${row.key}-price`} className="sr-only">
                      Ticket type {n} price (₹)
                    </label>
                    <input
                      id={`type-${row.key}-price`}
                      type="number"
                      min={0}
                      step="0.01"
                      className="input"
                      value={row.price}
                      onChange={setRow(row.key, 'price')}
                      placeholder="₹ price"
                      aria-invalid={Boolean(error('price'))}
                    />
                    <FieldMessage id={`type-${row.key}-price-error`} message={error('price')} />
                  </div>
                  <div>
                    {row.id === undefined ? (
                      <>
                        <label htmlFor={`type-${row.key}-seats`} className="sr-only">
                          Ticket type {n} seats
                        </label>
                        <input
                          id={`type-${row.key}-seats`}
                          type="number"
                          min={0}
                          step={1}
                          className="input"
                          value={row.seats}
                          onChange={setRow(row.key, 'seats')}
                          placeholder="Seats"
                          aria-invalid={Boolean(error('seatsAvailable'))}
                        />
                        <FieldMessage id={`type-${row.key}-seats-error`} message={error('seatsAvailable')} />
                      </>
                    ) : (
                      <p className="px-1 py-2.5 text-sm text-ink-500">{row.seatsLeft} left</p>
                    )}
                  </div>
                  {row.id === undefined && rows.length > 1 ? (
                    <button
                      type="button"
                      className="rounded-lg px-2 py-2.5 text-sm text-ink-400 hover:bg-paper-100 hover:text-red-600"
                      aria-label={`Remove ticket type ${n}`}
                      onClick={() => setRows((current) => current.filter((candidate) => candidate.key !== row.key))}
                    >
                      ✕
                    </button>
                  ) : (
                    <span className="w-8" />
                  )}
                </div>
              );
            })}
          </div>
          <FieldMessage id="event-ticketTypes-error" message={errors.ticketTypes} />
          {rows.length < MAX_TICKET_TYPES && (
            <button
              type="button"
              className="mt-3 text-sm font-semibold text-ink-700 underline-offset-4 hover:underline"
              onClick={() => setRows((current) => [...current, newRow()])}
            >
              + Add ticket type
            </button>
          )}
        </fieldset>

        <div>
          <label htmlFor="event-imageUrl" className="label">
            Poster image URL <span className="font-normal text-ink-400">(optional)</span>
          </label>
          <input
            {...field('imageUrl')}
            type="url"
            className="input"
            value={values.imageUrl}
            onChange={set('imageUrl')}
            placeholder="https://..."
          />
          <FieldMessage id="event-imageUrl-error" message={errors.imageUrl} />
        </div>

        <div>
          <label htmlFor="event-description" className="label">
            Description <span className="font-normal text-ink-400">(optional)</span>
          </label>
          <textarea
            {...field('description')}
            rows={3}
            maxLength={2000}
            className="input"
            value={values.description}
            onChange={set('description')}
            placeholder="What should people know about this event?"
          />
          <FieldMessage id="event-description-error" message={errors.description} />
        </div>

        {!isCreate && (
          <p className="rounded-xl bg-paper-100 px-3.5 py-2.5 text-xs text-ink-500">
            Seats of existing ticket types change through bookings and the <strong>Add seats</strong> action, so
            they are not edited here. Ticket types that may have bookings can be renamed but not removed.
          </p>
        )}

        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : isCreate ? 'Create event' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
