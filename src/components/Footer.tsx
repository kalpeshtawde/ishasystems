import React from 'react';
import { Terminal } from 'lucide-react';
import { useLanguage } from '../i18n';
import { FacebookIcon, MessengerIcon, WhatsAppIcon } from './BrandIcons';
import { MESSENGER_URL, WHATSAPP_URL } from '../links';

export const Footer: React.FC = () => {
  const { t } = useLanguage();
  return (
    <footer className="bg-[#0B192C] text-slate-400 pt-12 pb-28 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid md:grid-cols-3 gap-8 items-center border-b border-slate-800 pb-8">
          <div className="flex items-center gap-2">
            <Terminal className="text-[#FF6500] h-5 w-5" />
            <span className="font-bold text-lg text-white">Isha<span className="text-[#FF6500]">Systems</span></span>
          </div>
          <div className="text-sm text-center md:text-left">
            {t.footer.tagline}
          </div>
          <div className="text-sm md:text-right">
            <p className="font-semibold text-white">{t.footer.founderName}</p>
            <p className="text-xs text-slate-400">{t.footer.founderTitle}</p>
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
              className="text-[#1877F2] hover:text-white transition-colors"
            >
              <FacebookIcon className="h-5 w-5" />
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with Isha Systems on WhatsApp"
              className="text-[#25D366] hover:text-white transition-colors"
            >
              <WhatsAppIcon className="h-5 w-5" />
            </a>
            <a
              href={MESSENGER_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Message Isha Systems on Messenger"
              className="text-[#0084FF] hover:text-white transition-colors"
            >
              <MessengerIcon className="h-5 w-5" />
            </a>
            <a href="#privacy" className="hover:text-white">{t.footer.privacy}</a>
            <a href="#terms" className="hover:text-white">{t.footer.terms}</a>
          </div>
        </div>
      </div>
    </footer>
  );
};
