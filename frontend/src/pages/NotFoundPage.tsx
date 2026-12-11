import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="py-24 text-center">
      <p className="text-sm font-semibold text-indigo-600">404</p>
      <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Page not found</h1>
      <p className="mt-2 text-slate-500">The page you are looking for doesn't exist.</p>
      <Link to="/" className="btn-primary mt-6">
        Back to events
      </Link>
    </div>
  );
}
