import { useState, type FormEvent } from 'react';
import type { EventItem } from '../api/types';
import { errorMessage, FieldMessage, FormError } from './FormError';
import { Modal } from './Modal';

interface AddSeatsDialogProps {
  event: EventItem;
  onSubmit: (seats: number) => Promise<void>;
  onClose: () => void;
}

/** Admin action: add a whole number of seats (>= 1) to an event. */
export function AddSeatsDialog({ event, onSubmit, onClose }: AddSeatsDialogProps) {
  const [seatsText, setSeatsText] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const seats = Number(seatsText);
    if (seatsText.trim() === '' || !Number.isInteger(seats) || seats < 1) {
      setFieldError('Enter a whole number of at least 1');
      return;
    }
    setFieldError(undefined);
    setSubmitting(true);
    try {
      await onSubmit(seats);
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Add seats" eyebrow={event.name} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <p className="text-sm text-slate-600">
          <strong className="text-slate-900">{event.seatsAvailable}</strong> seat
          {event.seatsAvailable === 1 ? ' is' : 's are'} available right now.
        </p>
        <FormError message={error} />
        <div>
          <label htmlFor="seats-to-add" className="label">
            Seats to add
          </label>
          <input
            id="seats-to-add"
            type="number"
            min={1}
            step={1}
            className="input"
            placeholder="50"
            value={seatsText}
            onChange={(e) => setSeatsText(e.target.value)}
            aria-invalid={Boolean(fieldError)}
            aria-describedby="seats-to-add-error"
          />
          <FieldMessage id="seats-to-add-error" message={fieldError} />
        </div>
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? 'Adding...' : 'Add seats'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
