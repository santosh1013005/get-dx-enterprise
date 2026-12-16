import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex h-80 flex-col items-center justify-center gap-3 text-center">
      <p className="text-5xl font-semibold text-slate-300">404</p>
      <p className="text-sm text-slate-500">This page does not exist.</p>
      <Link to="/dashboard/org" className="text-sm font-medium text-indigo-600 hover:text-indigo-800">
        Back to dashboard
      </Link>
    </div>
  );
}
