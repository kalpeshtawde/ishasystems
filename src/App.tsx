import { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Home } from './pages/Home';
import { Contact } from './pages/Contact';
import { Portfolio } from './pages/Portfolio';
import { Pricing } from './pages/Pricing';
import { PrivacyPolicy } from './pages/PrivacyPolicy';
import { TermsOfService } from './pages/TermsOfService';
import { Unsubscribe } from './pages/Unsubscribe';
import { useLanguage } from './i18n';
import { applySeo } from './seo';

/**
 * Tawk.to live chat — homepage only.
 *
 * The embed is loaded from the app (not index.html) so the widget appears
 * only on the main site's homepage and is hidden on every other page.
 */
const TAWK_EMBED_SRC = 'https://embed.tawk.to/6a22b66a8705f01c35096c0e/1jqbph3uh';

interface TawkApi {
  show?: () => void;
  hide?: () => void;
  onLoad?: () => void;
  customStyle?: unknown;
}

let tawkShouldShow = false;

function setTawkVisibility(visible: boolean) {
  const w = window as unknown as { Tawk_API?: TawkApi };
  tawkShouldShow = visible;

  // Widget already loaded — just show or hide it.
  if (w.Tawk_API) {
    if (visible) w.Tawk_API.show?.();
    else w.Tawk_API.hide?.();
    return;
  }

  // Never load the embed unless we actually need it.
  if (!visible || document.getElementById('tawk-script')) return;

  // Configure before the embed script creates the widget.
  w.Tawk_API = w.Tawk_API ?? {};
  w.Tawk_API.customStyle = {
    visibility: {
      desktop: { position: 'br', xOffset: 20, yOffset: 20 },
      mobile: { position: 'br', xOffset: 15, yOffset: 15 },
    },
  };
  // If the user leaves the homepage while the script is still loading, hide
  // the widget the moment it initializes instead of letting it pop in.
  w.Tawk_API.onLoad = () => {
    const api = (window as unknown as { Tawk_API?: TawkApi }).Tawk_API;
    if (tawkShouldShow) api?.show?.();
    else api?.hide?.();
  };

  const script = document.createElement('script');
  script.id = 'tawk-script';
  script.async = true;
  script.src = TAWK_EMBED_SRC;
  script.charset = 'UTF-8';
  script.setAttribute('crossorigin', '*');
  document.body.appendChild(script);
}

function App() {
  // Active UI language (en / es) drives localized <head> metadata.
  const { lang } = useLanguage();

  // Local state manager to drive sub-page routing without heavy multi-router
  // bundles. Initialized lazily from the URL hash so deep links work on
  // first paint.
  const [currentTab, setCurrentTab] = useState<string>(
    () => window.location.hash.replace('#', '') || 'home',
  );

  // Keep document head metadata in sync with the active tab and language
  useEffect(() => {
    applySeo(currentTab, lang);
  }, [currentTab, lang]);

  // Tawk.to live chat: homepage only — hidden on other pages.
  useEffect(() => {
    setTawkVisibility(currentTab === 'home');
  }, [currentTab]);

  // Update URL hash when tab changes
  const handleTabChange = (tab: string) => {
    setCurrentTab(tab);
    window.location.hash = tab;
  };

  // Listen for hash changes (back/forward browser navigation)
  useEffect(() => {
    const handleHashChange = () => {
      setCurrentTab(window.location.hash.replace('#', '') || 'home');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const renderContent = () => {
    switch (currentTab) {
      case 'home':
        return <Home setCurrentTab={handleTabChange} />;
      case 'portfolio':
        return <Portfolio setCurrentTab={handleTabChange} />;
      case 'pricing':
        return <Pricing />;
      case 'contact':
        return <Contact />;
      case 'privacy':
        return <PrivacyPolicy />;
      case 'terms':
        return <TermsOfService />;
      case 'unsubscribe':
        return <Unsubscribe />;
      default:
        return <Home setCurrentTab={handleTabChange} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F1F6F9]">
      <div>
        {/* Top info bar */}
        <div className="hidden md:flex" style={{
          background: '#1a2e44',
          height: '36px'
        }}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8" style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            height: '100%',
            width: '100%'
          }}>
            <a 
              href="tel:+14047020806"
              style={{
                color: 'rgba(255,255,255,0.95)',
                fontSize: '14px',
                fontWeight: 700,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              📞 +1 404-702-0806
            </a>
            <a 
              href="mailto:support@ishasystems.com"
              style={{
                color: 'rgba(255,255,255,0.95)',
                fontSize: '14px',
                fontWeight: 700,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              ✉ support@ishasystems.com
            </a>
          </div>
        </div>
        
        {/* Pass state dispatch handlers into navigation layout context */}
        <Navbar currentTab={currentTab} setCurrentTab={handleTabChange} />
        <main className="transition-all duration-300">
          {renderContent()}
        </main>
      </div>
      <Footer />
    </div>
  );
}

export default App;
