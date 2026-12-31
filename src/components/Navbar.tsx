import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, Menu, X } from 'lucide-react';
import { useLanguage } from '../i18n';

interface NavbarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
}

const LanguageToggle: React.FC = () => {
  const { lang, setLang } = useLanguage();
  return (
    <div
      className="inline-flex items-center rounded-full border border-[#e2edf7] bg-[#f8fafc] p-0.5"
      role="group"
      aria-label="Language selector"
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-3 py-1 text-xs font-bold rounded-full transition-all ${
          lang === 'en' ? 'bg-[#0f1f4d] text-white shadow-sm' : 'text-[#64748b] hover:text-[#0f1f4d]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('es')}
        aria-pressed={lang === 'es'}
        className={`px-3 py-1 text-xs font-bold rounded-full transition-all ${
          lang === 'es' ? 'bg-[#0f1f4d] text-white shadow-sm' : 'text-[#64748b] hover:text-[#0f1f4d]'
        }`}
      >
        ES
      </button>
    </div>
  );
};

export const Navbar: React.FC<NavbarProps> = ({ currentTab, setCurrentTab }) => {
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);
  const productsRef = useRef<HTMLDivElement>(null);

  // Show a shadow once the page scrolls, and tuck the header away while
  // scrolling down so it doesn't eat mobile viewport. Any upward scroll
  // brings it back; an open mobile menu keeps it pinned.
  useEffect(() => {
    lastScrollY.current = window.scrollY;

    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 8);

      if (menuOpen || y < 120) {
        setHidden(false);
      } else if (y > lastScrollY.current + 4) {
        setHidden(true);
      } else if (y < lastScrollY.current - 4) {
        setHidden(false);
      }

      lastScrollY.current = y;
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [menuOpen]);

  // Close the Products dropdown on outside click or Escape.
  useEffect(() => {
    if (!productsOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!productsRef.current?.contains(event.target as Node)) setProductsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProductsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [productsOpen]);

  // Navigate then close the mobile menu
  const handleNav = (tab: string) => {
    setCurrentTab(tab);
    setMenuOpen(false);
  };

  return (
    <header className={`sticky top-0 z-50 transition-transform duration-300 will-change-transform ${hidden ? '-translate-y-full' : 'translate-y-0'}`}>
    <nav className={`bg-white border-b border-[#e2edf7] transition-shadow duration-300 ${scrolled ? 'shadow-[0_6px_24px_rgba(15,31,77,0.10)]' : 'shadow-none'}`} aria-label="Primary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div
            className="flex items-center cursor-pointer"
            onClick={() => handleNav('home')}
          >
            <span className="font-extrabold text-xl tracking-tight text-[#0f1f4d]">ISHA</span>
            <span className="font-normal text-xl tracking-wide text-[#0f1f4d] ml-1.5 opacity-80">SYSTEMS</span>
          </div>

          <div className="flex items-center gap-4 md:gap-8">
            <div className="hidden lg:flex items-center gap-8">
              <button
                onClick={() => handleNav('pricing')}
                className={`text-[12.5px] font-semibold tracking-[0.05em] uppercase transition-colors ${currentTab === 'pricing' ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
              >
                {t.nav.pricing}
              </button>
              <button
                onClick={() => handleNav('portfolio')}
                className={`text-[12.5px] font-semibold tracking-[0.05em] uppercase transition-colors ${currentTab === 'portfolio' ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
              >
                {t.nav.portfolio}
              </button>
              <div className="relative" ref={productsRef}>
                <button
                  type="button"
                  onClick={() => setProductsOpen((open) => !open)}
                  aria-expanded={productsOpen}
                  aria-haspopup="true"
                  className={`inline-flex items-center gap-1 text-[12.5px] font-semibold tracking-[0.05em] uppercase transition-colors ${productsOpen ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
                >
                  {t.nav.products}
                  <ChevronDown className={`h-4 w-4 transition-transform ${productsOpen ? 'rotate-180' : ''}`} />
                </button>
                {productsOpen && (
                  <div className="absolute left-1/2 top-full z-50 mt-3 w-72 -translate-x-1/2 rounded-xl border border-[#e2edf7] bg-white p-2 shadow-[0_18px_40px_rgba(15,31,77,0.16)]">
                    <a
                      href="https://dropchat.ishasystems.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setProductsOpen(false)}
                      className="flex items-start gap-3 rounded-lg p-3 transition-colors hover:bg-[#f8fafc]"
                    >
                      <img
                        src="/dropchat-logo.svg"
                        alt=""
                        aria-hidden="true"
                        className="h-9 w-9 shrink-0"
                      />
                      <span className="flex-1">
                        <span className="block text-sm font-semibold text-[#0f1f4d]">{t.nav.dropchat}</span>
                        <span className="mt-0.5 block text-xs leading-snug text-[#64748b]">{t.nav.dropchatDesc}</span>
                      </span>
                      <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-[#94a3b8]" />
                    </a>
                  </div>
                )}
              </div>
              <button
                onClick={() => handleNav('contact')}
                className={`text-[12.5px] font-semibold tracking-[0.05em] uppercase transition-colors ${currentTab === 'contact' ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
              >
                {t.nav.contact}
              </button>
              <button
                onClick={() => handleNav('contact')}
                className="bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-bold px-6 py-2.5 rounded-lg transition-all shadow-md"
              >
                {t.nav.getStarted}
              </button>
            </div>
            <LanguageToggle />
            {/* Mobile hamburger toggle */}
            <button
              type="button"
              className="lg:hidden inline-flex items-center justify-center text-[#0f1f4d] p-1"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu panel */}
      {menuOpen && (
        <div className="lg:hidden border-t border-[#e2edf7] bg-white px-4 sm:px-6 py-4 flex flex-col gap-2">
          <button
            onClick={() => handleNav('pricing')}
            className={`text-left text-[13px] font-semibold tracking-[0.05em] uppercase py-2 transition-colors ${currentTab === 'pricing' ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
          >
            {t.nav.pricing}
          </button>
          <button
            onClick={() => handleNav('portfolio')}
            className={`text-left text-[13px] font-semibold tracking-[0.05em] uppercase py-2 transition-colors ${currentTab === 'portfolio' ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
          >
            {t.nav.portfolio}
          </button>
          <div className="mt-1 border-t border-[#e2edf7] pt-2">
            <p className="px-1 pb-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-[#94a3b8]">
              {t.nav.products}
            </p>
            <a
              href="https://dropchat.ishasystems.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="flex items-center justify-between py-2 text-[13px] font-semibold tracking-[0.05em] uppercase text-[#374151] transition-colors hover:text-[#0ea5e9]"
            >
              <span className="inline-flex items-center gap-2">
                <img src="/dropchat-logo.svg" alt="" aria-hidden="true" className="h-4 w-4" />
                {t.nav.dropchat}
              </span>
              <ExternalLink className="h-4 w-4 text-[#94a3b8]" />
            </a>
          </div>
          <button
            onClick={() => handleNav('contact')}
            className={`text-left text-[13px] font-semibold tracking-[0.05em] uppercase py-2 transition-colors ${currentTab === 'contact' ? 'text-[#0ea5e9]' : 'text-[#374151] hover:text-[#0ea5e9]'}`}
          >
            {t.nav.contact}
          </button>
          <button
            onClick={() => handleNav('contact')}
            className="bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-bold px-6 py-2.5 rounded-lg transition-all shadow-md text-center mt-1"
          >
            {t.nav.getStarted}
          </button>
        </div>
      )}
    </nav>
    </header>
  );
};
