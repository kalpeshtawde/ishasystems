import React, { useState } from 'react';
import { CheckCircle2, Loader2, Phone, Mail } from 'lucide-react';
import { useLanguage } from '../i18n';
import { MessengerIcon, WhatsAppIcon } from '../components/BrandIcons';
import { MESSENGER_URL, WHATSAPP_URL } from '../links';

export const Contact: React.FC = () => {
  const { t } = useLanguage();
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload = {
      businessName: String(fd.get('businessName') || ''),
      yourName: String(fd.get('yourName') || ''),
      yourEmail: String(fd.get('yourEmail') || ''),
      phone: String(fd.get('phone') || ''),
      businessDo: String(fd.get('businessDo') || ''),
    };

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error('Request failed');
      setSubmitted(true);
      form.reset();
    } catch {
      setError(t.contact.errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {/* Breadcrumb */}
      <div className="bg-white border-b border-[#e2edf7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <div style={{ fontFamily: 'DM Sans, sans-serif', fontSize: '14px', color: '#64748b' }}>
            <a href="#home" style={{ color: '#64748b', textDecoration: 'none', transition: 'color 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.color = '#f97316'} onMouseLeave={(e) => e.currentTarget.style.color = '#64748b'}>Home</a> <span style={{ margin: '0 8px' }}>›</span> <span style={{ color: '#0f1f4d', fontWeight: 600 }}>Contact Us</span>
          </div>
        </div>
      </div>

      {/* Main Contact Section with Background Image */}
      <section 
        className="relative min-h-[600px] bg-white lg:bg-[url('/contact-bg.png')] bg-no-repeat"
        style={{
          backgroundSize: '85% auto',
          backgroundPosition: 'right center'
        }}
      >
        {/* Content Container */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-xl">
            {/* Header */}
            <div className="text-[#64748b] text-xs font-semibold tracking-widest uppercase mb-3" style={{ fontFamily: 'DM Sans, sans-serif' }}>
              {t.contact.getInTouch}
            </div>
            <h1 className="text-[36px] font-bold text-[#0f1f4d] mb-4" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              {t.contact.title}
            </h1>
            <p className="text-[#64748b] text-[15px] mb-6" style={{ fontFamily: 'DM Sans, sans-serif', lineHeight: 1.6 }}>
              {t.contact.sub}
            </p>

            {/* Quick contact methods */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-[#e2edf7] bg-white p-3 shadow-sm hover:shadow-md hover:border-[#25D366] transition-all"
              >
                <span className="h-9 w-9 rounded-full bg-[#25D366]/10 text-[#25D366] flex items-center justify-center flex-shrink-0">
                  <WhatsAppIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[#0f1f4d] text-[13px] font-bold" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                    {t.contact.whatsapp}
                  </span>
                  <span className="block text-[#64748b] text-[11.5px]" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                    {t.contact.chatNow}
                  </span>
                </span>
              </a>
              <a
                href={MESSENGER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-[#e2edf7] bg-white p-3 shadow-sm hover:shadow-md hover:border-[#0084FF] transition-all"
              >
                <span className="h-9 w-9 rounded-full bg-[#0084FF]/10 text-[#0084FF] flex items-center justify-center flex-shrink-0">
                  <MessengerIcon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[#0f1f4d] text-[13px] font-bold" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                    {t.contact.messenger}
                  </span>
                  <span className="block text-[#64748b] text-[11.5px]" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                    {t.contact.messageUs}
                  </span>
                </span>
              </a>
              <a
                href="tel:+14047020806"
                className="flex items-center gap-3 rounded-xl border border-[#e2edf7] bg-white p-3 shadow-sm hover:shadow-md hover:border-[#EA580C] transition-all"
              >
                <span className="h-9 w-9 rounded-full bg-[#EA580C]/10 text-[#EA580C] flex items-center justify-center flex-shrink-0">
                  <Phone className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[#0f1f4d] text-[13px] font-bold" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                    {t.contact.phoneLabel}
                  </span>
                  <span className="block text-[#64748b] text-[11px] leading-tight" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                    +1 404-702-0806
                  </span>
                </span>
              </a>
              <a
                href="mailto:support@ishasystems.com"
                className="flex items-center gap-3 rounded-xl border border-[#e2edf7] bg-white p-3 shadow-sm hover:shadow-md hover:border-[#EA580C] transition-all"
              >
                <span className="h-9 w-9 rounded-full bg-[#EA580C]/10 text-[#EA580C] flex items-center justify-center flex-shrink-0">
                  <Mail className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[#0f1f4d] text-[13px] font-bold" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                    {t.contact.emailLabel}
                  </span>
                  <span className="block text-[#64748b] text-[11px] leading-tight" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                    support@<wbr />ishasystems.com
                  </span>
                </span>
              </a>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-6">
              <div className="h-px flex-1 bg-[#e2edf7]" />
              <span className="text-[#94a3b8] text-[11px] font-bold tracking-[0.2em] uppercase" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                {t.contact.or}
              </span>
              <div className="h-px flex-1 bg-[#e2edf7]" />
            </div>

            {/* Contact Form */}
            <div className="bg-white rounded-xl p-6 shadow-lg" style={{ border: '1px solid #e5e7eb' }}>
              {submitted ? (
                <div className="text-center py-8">
                  <CheckCircle2 className="text-emerald-500 h-14 w-14 mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-[#0f1f4d] mb-2" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                    {t.contact.successTitle}
                  </h3>
                  <p className="text-[#64748b] text-sm" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                    {t.contact.successDesc}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit}>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <input
                      type="text"
                      name="yourName"
                      required
                      placeholder={t.contact.yourNamePlaceholder}
                      className="w-full p-3 rounded-lg text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      style={{
                        border: '1px solid #e5e7eb',
                        background: '#f9fafb',
                        color: '#0f1f4d',
                        fontFamily: 'DM Sans, sans-serif'
                      }}
                    />
                    <input
                      type="email"
                      name="yourEmail"
                      required
                      placeholder={t.contact.emailPlaceholder}
                      className="w-full p-3 rounded-lg text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      style={{
                        border: '1px solid #e5e7eb',
                        background: '#f9fafb',
                        color: '#0f1f4d',
                        fontFamily: 'DM Sans, sans-serif'
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <input
                      type="text"
                      name="businessName"
                      placeholder={t.contact.businessNamePlaceholder}
                      className="w-full p-3 rounded-lg text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      style={{
                        border: '1px solid #e5e7eb',
                        background: '#f9fafb',
                        color: '#0f1f4d',
                        fontFamily: 'DM Sans, sans-serif'
                      }}
                    />
                    <input
                      type="tel"
                      name="phone"
                      placeholder={t.contact.phoneNumberPlaceholder}
                      className="w-full p-3 rounded-lg text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                      style={{
                        border: '1px solid #e5e7eb',
                        background: '#f9fafb',
                        color: '#0f1f4d',
                        fontFamily: 'DM Sans, sans-serif'
                      }}
                    />
                  </div>

                  <div className="mb-4">
                    <textarea
                      rows={4}
                      name="businessDo"
                      required
                      placeholder={t.contact.writeMessagePlaceholder}
                      className="w-full p-3 rounded-lg text-[14px] focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none"
                      style={{
                        border: '1px solid #e5e7eb',
                        background: '#f9fafb',
                        color: '#0f1f4d',
                        fontFamily: 'DM Sans, sans-serif'
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#C84B2D] py-3 text-[14px] font-bold tracking-[0.04em] text-white uppercase transition-all hover:bg-[#b54328] disabled:opacity-70"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {loading ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Sending...</>
                    ) : (
                      <>{t.contact.submitRequest}</>
                    )}
                  </button>

                  {error && (
                    <div className="mt-3 text-center text-[13px] text-red-600" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                      {error}
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
