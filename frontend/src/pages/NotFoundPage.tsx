import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="py-24 text-center">
      <p className="text-sm font-semibold text-ink-500">404</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-ink-900">Page not found</h1>
      <p className="mt-2 text-ink-500">The page you are looking for doesn't exist.</p>
      <Link to="/" className="btn-primary mt-6">
        Back to events
      </Link>
    </div>
  );
}
