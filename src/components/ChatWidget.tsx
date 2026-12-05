import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, RotateCcw, Send, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import { MessengerIcon, WhatsAppIcon } from './BrandIcons';
import { MESSENGER_URL, WHATSAPP_URL } from '../links';

type ChatMessage = { role: 'user' | 'assistant'; content: string };
type Block = { type: 'p' | 'ul' | 'ol'; lines: string[] };

const BULLET = /^[-*•]\s+(.*)$/;
const ORDERED = /^\d+[.)]\s+(.*)$/;

/** Split a reply into paragraphs and lists so answers don't render as one flat block. */
function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;

  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) {
      current = null;
      continue;
    }
    const bullet = BULLET.exec(line);
    const ordered = ORDERED.exec(line);
    const type: Block['type'] = bullet ? 'ul' : ordered ? 'ol' : 'p';
    const content = bullet?.[1] ?? ordered?.[1] ?? line;
    if (!current || current.type !== type) {
      current = { type, lines: [] };
      blocks.push(current);
    }
    current.lines.push(content);
  }

  return blocks;
}

function renderInline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
}

const RichText: React.FC<{ text: string }> = ({ text }) => (
  <div className="space-y-2.5">
    {parseBlocks(text).map((block, bi) => {
      if (block.type === 'ul') {
        return (
          <ul key={bi} className="list-disc pl-4 space-y-1">
            {block.lines.map((line, li) => <li key={li}>{renderInline(line)}</li>)}
          </ul>
        );
      }
      if (block.type === 'ol') {
        return (
          <ol key={bi} className="list-decimal pl-4 space-y-1">
            {block.lines.map((line, li) => <li key={li}>{renderInline(line)}</li>)}
          </ol>
        );
      }
      return <p key={bi}>{renderInline(block.lines.join(' '))}</p>;
    })}
  </div>
);

const Bubble: React.FC<{ role: ChatMessage['role']; text: string }> = ({ role, text }) => (
  <div className={`flex ${role === 'user' ? 'justify-end' : 'justify-start'}`}>
    <div
      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed ${
        role === 'user'
          ? 'whitespace-pre-wrap bg-[#0f1f4d] text-white rounded-br-md'
          : 'bg-white text-[#0f1f4d] border border-[#e2edf7] rounded-bl-md'
      }`}
      style={{ fontFamily: 'DM Sans, sans-serif' }}
    >
      {role === 'assistant' ? <RichText text={text} /> : text}
    </div>
  </div>
);

/**
 * Floating AI assistant. Answers are generated server-side by /api/chat from
 * the pricing, terms, and privacy copy, so the OpenAI key never reaches the
 * browser.
 */
export const ChatWidget: React.FC = () => {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading, error, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || loading) return;

    const next: ChatMessage[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.reply) throw new Error('chat failed');
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch {
      setError(t.chat.error);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setMessages([]);
    setInput('');
    setError(null);
  };

  return (
    <>
      <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-2.5">
        {!open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t.chat.launcher}
            className="rounded-full bg-white border border-[#e2edf7] pl-3.5 pr-4 py-2.5 text-[13px] font-semibold text-[#0f1f4d] shadow-[0_8px_24px_rgba(15,31,77,0.16)] hover:border-[#EA580C] hover:text-[#c2410c] transition-colors"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            <span className="sm:hidden">{t.chat.pillShort}</span>
            <span className="hidden sm:inline">{t.chat.pillLong}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? t.chat.close : t.chat.launcher}
          aria-expanded={open}
          title={open ? t.chat.close : t.chat.launcher}
          className="relative h-14 w-14 rounded-full bg-[#EA580C] hover:bg-[#c2410c] text-white shadow-[0_8px_24px_rgba(234,88,12,0.4)] flex items-center justify-center transition-all hover:-translate-y-0.5"
        >
          {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
          {!open && (
            <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#10b981] border-2 border-white" />
          )}
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={t.chat.title}
          className="fixed z-[60] bottom-24 left-4 right-4 sm:left-auto sm:right-5 sm:w-[380px] h-[min(560px,calc(100vh_-_8rem))] flex flex-col rounded-[20px] overflow-hidden bg-white border border-[#e2edf7] shadow-[0_24px_64px_rgba(15,31,77,0.28)]"
        >
          <div className="bg-[#0f1f4d] text-white px-4 py-3.5 flex items-start gap-3">
            <div className="h-9 w-9 rounded-full bg-[#EA580C] flex items-center justify-center flex-shrink-0">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-[15px] leading-tight" style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                {t.chat.title}
              </div>
              <div className="text-[#94a3b8] text-[12px] leading-snug mt-0.5" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                {t.chat.subtitle}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={reset}
                  aria-label={t.chat.clear}
                  title={t.chat.clear}
                  className="p-1.5 rounded-full text-[#cbd5e1] hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.chat.close}
                className="p-1.5 rounded-full text-[#cbd5e1] hover:bg-white/10 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            className="flex-1 overflow-y-auto px-4 py-4 bg-[#f8fafc] space-y-3"
          >
            <Bubble role="assistant" text={t.chat.welcome} />

            {messages.map((m, i) => (
              <Bubble key={i} role={m.role} text={m.content} />
            ))}

            {loading && (
              <div className="flex items-center gap-1.5 bg-white border border-[#e2edf7] rounded-2xl rounded-bl-md px-4 py-3 w-fit">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="h-1.5 w-1.5 rounded-full bg-[#94a3b8] animate-bounce"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            )}

            {error && (
              <div className="text-[13px] text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                {error}
              </div>
            )}

            {messages.length === 0 && !loading && (
              <div className="pt-1 flex flex-col gap-2">
                {t.chat.suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="text-left text-[13px] text-[#0f1f4d] bg-white border border-[#e2edf7] hover:border-[#EA580C] hover:text-[#c2410c] rounded-xl px-3 py-2 transition-colors"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[#e2edf7] bg-white px-3 pt-2.5 pb-2">
            <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
              <span className="text-[11px] text-[#94a3b8]" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                {t.chat.talkHuman}
              </span>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-[#25D366]/10 text-[#128C4A] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#25D366]/20 transition-colors"
                style={{ fontFamily: 'DM Sans, sans-serif' }}
              >
                <WhatsAppIcon className="h-3 w-3" />
                {t.chat.whatsapp}
              </a>
              <a
                href={MESSENGER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-[#0084FF]/10 text-[#0068cc] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#0084FF]/20 transition-colors"
                style={{ fontFamily: 'DM Sans, sans-serif' }}
              >
                <MessengerIcon className="h-3 w-3" />
                {t.chat.messenger}
              </a>
            </div>
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                placeholder={t.chat.placeholder}
                className="flex-1 resize-none max-h-24 rounded-xl border border-[#e2edf7] bg-[#f8fafc] px-3 py-2.5 text-[14px] text-[#0f1f4d] placeholder-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#EA580C]/30 focus:border-[#EA580C]"
                style={{ fontFamily: 'DM Sans, sans-serif' }}
              />
              <button
                type="button"
                onClick={() => send(input)}
                disabled={!input.trim() || loading}
                aria-label={t.chat.send}
                className="h-10 w-10 flex-shrink-0 rounded-xl bg-[#EA580C] hover:bg-[#c2410c] disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <div className="text-[10.5px] text-[#94a3b8] mt-1.5 text-center leading-snug" style={{ fontFamily: 'DM Sans, sans-serif' }}>
              {t.chat.disclaimer}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
