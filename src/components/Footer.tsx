import React from 'react';
import { Terminal } from 'lucide-react';
import { useLanguage } from '../i18n';

export const Footer: React.FC = () => {
  const { t } = useLanguage();
  return (
    <footer className="bg-[#0B192C] text-slate-400 py-12 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid md:grid-cols-3 gap-8 items-center border-b border-slate-800 pb-8">
          <div className="flex items-center gap-2">
            <Terminal className="text-[#FF6500] h-5 w-5" />
            <span className="font-bold text-lg text-white">Isha<span className="text-[#FF6500]">Systems</span></span>
          </div>
          <div className="text-sm text-center md:text-left">
            {t.footer.tagline}
          </div>
          <div className="text-sm md:text-right text-slate-300">
            {t.footer.managed}
          </div>
        </div>
        <div className="pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-xs">
          <div>&copy; {new Date().getFullYear()} Isha Systems. {t.footer.rights}</div>
          <div className="flex items-center gap-6">
            <a
              href="https://www.facebook.com/profile.php?id=61590377446577"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Isha Systems on Facebook"
              className="text-slate-400 hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.77-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.88h2.78l-.45 2.9h-2.33V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
              </svg>
            </a>
            <a href="#privacy" className="hover:text-white">{t.footer.privacy}</a>
            <a href="#terms" className="hover:text-white">{t.footer.terms}</a>
          </div>
        </div>
      </div>
    </footer>
  );
};
