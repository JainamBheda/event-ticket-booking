import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { EVENT_CATEGORIES, type EventCategory, type EventInput, type EventItem } from '../api/types';
import { CATEGORY_STYLES } from '../lib/categories';
import { toIsoFromLocalInput, toLocalInputValue } from '../lib/format';
import { errorMessage, FieldMessage, FormError } from './FormError';
import { Modal } from './Modal';

type EventDetails = Omit<EventInput, 'seatsAvailable'>;

interface EventFormDialogProps {
  /** The event being edited; omit to create a new one. */
  event?: EventItem;
  onCreate?: (input: EventInput) => Promise<void>;
  onUpdate?: (id: number, changes: EventDetails) => Promise<void>;
  onClose: () => void;
}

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
  price: string;
  seatsAvailable: string;
}

type FormErrors = Partial<Record<keyof FormValues, string>>;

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
    price: event ? String(event.price) : '',
    seatsAvailable: '',
  };
}

/** Quick client-side checks; the API re-validates everything and its messages are shown too. */
function validate(values: FormValues, isCreate: boolean): FormErrors {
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
  const price = Number(values.price);
  if (values.price.trim() === '' || !Number.isFinite(price) || price < 0) {
    errors.price = 'Enter a price of 0 or more';
  }
  if (isCreate) {
    const seats = Number(values.seatsAvailable);
    if (values.seatsAvailable.trim() === '' || !Number.isInteger(seats) || seats < 0) {
      errors.seatsAvailable = 'Enter a whole number of seats';
    }
  }
  return errors;
}

/** Create or edit an event. Seats are set on creation only; afterwards use "Add seats". */
export function EventFormDialog({ event, onCreate, onUpdate, onClose }: EventFormDialogProps) {
  const isCreate = !event;
  const [values, setValues] = useState<FormValues>(() => initialValues(event));
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set =
    (field: keyof FormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((current) => ({ ...current, [field]: e.target.value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    const found = validate(values, isCreate);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const details: EventDetails = {
      code: values.code.trim(),
      name: values.name.trim(),
      venue: values.venue.trim(),
      category: values.category,
      startsAt: toIsoFromLocalInput(values.startsAt),
      price: Number(values.price),
      // Blank optional details are sent as null, which also clears them on an edit.
      endsAt: values.endsAt ? toIsoFromLocalInput(values.endsAt) : null,
      city: values.city.trim() || null,
      imageUrl: values.imageUrl.trim() || null,
      description: values.description.trim() || null,
    };

    setSubmitting(true);
    try {
      if (event) await onUpdate?.(event.id, details);
      else await onCreate?.({ ...details, seatsAvailable: Number(values.seatsAvailable) });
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

          <div>
            <label htmlFor="event-price" className="label">
              Ticket price (₹)
            </label>
            <input
              {...field('price')}
              type="number"
              min={0}
              step="0.01"
              className="input"
              value={values.price}
              onChange={set('price')}
              placeholder="1499"
            />
            <FieldMessage id="event-price-error" message={errors.price} />
          </div>

          {isCreate && (
            <div>
              <label htmlFor="event-seatsAvailable" className="label">
                Seats available
              </label>
              <input
                {...field('seatsAvailable')}
                type="number"
                min={0}
                step={1}
                className="input"
                value={values.seatsAvailable}
                onChange={set('seatsAvailable')}
                placeholder="250"
              />
              <FieldMessage id="event-seatsAvailable-error" message={errors.seatsAvailable} />
            </div>
          )}
        </div>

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
            Seat counts change through bookings and the <strong>Add seats</strong> action, so they are not edited here.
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
