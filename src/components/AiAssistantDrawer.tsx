/**
 * Telin NIT Operational Report Intelligence Dashboard
 * AI Assistant Drawer
 * 
 * Asisten penalaran semantik berbasis Gemini yang menjawab pertanyaan operasional
 * operator hanya berdasarkan data kanonikal nyata (Rule 51).
 */

import React, { useState } from 'react';
import { CanonicalReportState } from '../schema/types';
import { X, Send, Bot, User, Sparkles, HelpCircle, AlertCircle } from 'lucide-react';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  reportState: CanonicalReportState;
}

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const QUICK_QUESTIONS = [
  'Kenapa status PLN masih monitoring?',
  'Apakah suhu Kauditan 19.5°C sesuai guidance ASHRAE?',
  'Dari mana rujukan ambang batas RX dan TX optik?',
  'Kenapa nilai PUE tidak dapat dihitung?',
  'Berapa jam estimasi ketahanan solar genset saat ini?'
];

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  reportState
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Halo! Saya asisten intelijen operasional Telin NIT Manado & Kauditan. Anda dapat menanyakan evaluasi metrik optik SEA-US, PFE, lingkungan, ketahanan bahan bakar genset, atau kepatuhan standar internasional.',
      timestamp: '08:00'
    }
  ]);
  const [inputQuestion, setInputQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleSend = async (questionToSend?: string) => {
    const q = (questionToSend || inputQuestion).trim();
    if (!q || isLoading) return;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputQuestion('');
    setIsLoading(true);

    try {
      // Kirim state laporan kanonikal ke server
      const reportSummary = {
        metadata: reportState.metadata,
        executiveSummary: reportState.executiveSummary,
        optical: reportState.optical,
        pfe: reportState.pfe,
        siteCondition: reportState.siteCondition,
        bbmGenset: reportState.bbmGenset,
        bmhSecurity: reportState.bmhSecurity,
        onDuty: reportState.onDuty,
        conclusion: reportState.conclusion,
        nextFocus: reportState.nextFocus
      };

      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, reportSummary })
      });

      const data = await res.json();

      const aiMsg: Message = {
        id: `a-${Date.now()}`,
        sender: 'assistant',
        text: data.reply || 'Maaf, tidak ada tanggapan yang dihasilkan.',
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, aiMsg]);
    } catch (err: any) {
      const errorMsg: Message = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        text: 'Tidak dapat menghubungi server analisis. Data dashboard tidak berubah dan tidak ada nilai yang ditambahkan.',
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-200">
      
      {/* Header Drawer */}
      <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 bg-sky-500/20 text-sky-400 rounded-md">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm leading-tight">AI Operational Analyst</h3>
            <p className="text-[11px] text-slate-400">Grounded on Telin NIT Canonical Data</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Quick Prompts Chips */}
      <div className="p-3 bg-slate-50 border-b border-slate-200 overflow-x-auto whitespace-nowrap space-x-1.5 scrollbar-thin">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">
          Pertanyaan Cepat:
        </span>
        <div className="flex gap-1.5 flex-wrap">
          {QUICK_QUESTIONS.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(q)}
              className="text-[11px] px-2.5 py-1 bg-white hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 border border-slate-200 rounded-md text-slate-700 font-medium transition text-left shrink-0"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Message History */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4">
        {messages.map(m => {
          const isUser = m.sender === 'user';
          return (
            <div
              key={m.id}
              className={`flex items-start space-x-2.5 ${isUser ? 'flex-row-reverse space-x-reverse' : 'flex-row'}`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs ${
                  isUser ? 'bg-sky-600 text-white' : 'bg-slate-800 text-sky-400'
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div
                className={`max-w-[82%] p-3 rounded-lg text-xs leading-relaxed ${
                  isUser
                    ? 'bg-sky-600 text-white font-medium'
                    : 'bg-slate-100 text-slate-800 border border-slate-200'
                }`}
              >
                <div className="whitespace-pre-wrap">{m.text}</div>
                <div
                  className={`mt-1.5 text-[9px] flex items-center justify-between ${
                    isUser ? 'text-sky-200' : 'text-slate-400'
                  }`}
                >
                  <span>{m.timestamp}</span>
                </div>
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex items-center space-x-2 text-xs text-slate-500 animate-pulse">
            <Bot className="w-4 h-4 text-sky-600" />
            <span>AI sedang menganalisis data kanonikal...</span>
          </div>
        )}
      </div>

      {/* Input Form */}
      <div className="p-3 bg-white border-t border-slate-200">
        <form
          onSubmit={e => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center space-x-2"
        >
          <input
            type="text"
            value={inputQuestion}
            onChange={e => setInputQuestion(e.target.value)}
            placeholder="Tanyakan status optik, PFE, suhu, genset..."
            className="flex-1 px-3.5 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={!inputQuestion.trim() || isLoading}
            className="p-2 bg-sky-600 text-white rounded-lg hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
        <p className="text-[10px] text-slate-400 mt-1.5 text-center">
          Grounded on session data. Jawaban AI divalidasi oleh deterministic rules.
        </p>
      </div>

    </div>
  );
};
