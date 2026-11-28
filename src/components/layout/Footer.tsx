import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ExternalLink } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-white border-t border-slate-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center">
              <BookOpen className="w-3.5 h-3.5 text-white" />
            </div>
            <div>
              <span className="text-sm font-bold text-slate-900">DataPrep</span>
              <p className="text-xs text-slate-400">Learn. Practice. Evaluate. Master Data Science.</p>
            </div>
          </div>

          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-1">
            {[
              { label: 'Learning', to: '/learning' },
              { label: 'Practice', to: '/practice' },
              { label: 'Materials', to: '/materials' },
              { label: 'Profile', to: '/profile' },
            ].map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-sm text-slate-500 hover:text-slate-800 transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <a
              href="#"
              className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors rounded-lg hover:bg-slate-100"
              aria-label="GitHub"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} DataPrep. SWAYAM "Data Science Using Python" – 12-Week Course Platform.
          </p>
        </div>
      </div>
    </footer>
  );
};
