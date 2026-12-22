import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { Capacitor } from "@capacitor/core";
import { SpeechRecognition as NativeSpeechRecognition } from "@capacitor-community/speech-recognition";
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  FarmerAccount,
  Language,
  MarketPriceRecord,
  SchemeItem,
  WeatherReport,
} from '../types';
import { t } from '../i18n/translations';
import { askGroundedAssistant } from '../lib/services';

interface VoiceAssistantModalProps {
  isOpen: boolean;
  account: FarmerAccount;
  language: Language;
  weather: WeatherReport | null;
  marketPrices: MarketPriceRecord[];
  schemes: SchemeItem[];
  history: ChatMessage[];
  onSaveHistory: (messages: ChatMessage[]) => void;
  onClose: () => void;
}

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

interface MinimalSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({
  isOpen,
  account,
  language,
  weather,
  marketPrices,
  schemes,
  history,
  onSaveHistory,
  onClose,
}) => {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [partialTranscript, setPartialTranscript] = useState('');
  const [typedQuery, setTypedQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef<MinimalSpeechRecognition | null>(null);

  const stopSpeechOutput = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (Capacitor.isNativePlatform()) {
      void TextToSpeech.stop().catch(() => {});
    }
    setPhase((p) => (p === 'speaking' ? 'idle' : p));
  };

  const cleanupRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore cleanup errors
      }
      recognitionRef.current = null;
    }
  };

  // Automatic cleanup on close or unmount so no mic lock or speech leak remains
  useEffect(() => {
    if (!isOpen) {
      cleanupRecognition();
      stopSpeechOutput();
      setPhase('idle');
      setPartialTranscript('');
      setErrorMsg('');
    }
    return () => {
      cleanupRecognition();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const speakResponse = (text: string) => {
    if (Capacitor.isNativePlatform()) {
      void TextToSpeech.stop()
        .catch(() => {})
        .finally(() => {
          setPhase('speaking');
          void TextToSpeech.speak({
            text,
            lang: language === 'kn' ? 'kn-IN' : 'en-IN',
            rate: 1.0,
            pitch: 1.0,
            volume: 1.0,
          }).finally(() => {
            setPhase((p) => (p === 'speaking' ? 'idle' : p));
          });
        });
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setPhase('idle');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = language === 'kn' ? 'kn-IN' : 'en-IN';
      utter.rate = 0.96;
      utter.onstart = () => setPhase('speaking');
      utter.onend = () => setPhase('idle');
      utter.onerror = () => setPhase('idle');
      setPhase('speaking');
      window.speechSynthesis.speak(utter);
    } catch {
      setPhase('idle');
    }
  };

  const submitQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean) return;

    cleanupRecognition();
    stopSpeechOutput();
    setErrorMsg('');
    setPartialTranscript('');
    setTypedQuery('');
    setPhase('thinking');

    const userMsg: ChatMessage = {
      id: `chat-u-${Date.now()}`,
      ownerKey: account.ownerKey,
      role: 'user',
      text: clean,
      language,
      createdAt: new Date().toISOString(),
    };
    const nextWithUser = [...history, userMsg];
    onSaveHistory(nextWithUser);

    const groundedContext = {
      farmerLocation: {
        town: account.location.town,
        district: account.location.district,
        state: account.location.state,
      },
      primaryCrops: account.primaryCrops,
      weather: weather
        ? {
            temperatureC: weather.temperature,
            feelsLikeC: weather.feelsLike,
            humidityPercent: weather.humidity,
            windSpeedKmh: weather.windSpeed,
            rainfallMm: weather.rainfall,
            nextDayRainProbabilityPercent: weather.daily[0]?.rainProbability ?? 0,
            isCachedOffline: weather.isCachedOffline,
          }
        : null,
      marketPrices: marketPrices.slice(0, 8).map((m) => ({
        commodity: m.commodity,
        marketName: m.marketName,
        district: m.district,
        state: m.state,
        minPriceINR: m.minPrice,
        maxPriceINR: m.maxPrice,
        modalPriceINR: m.modalPrice,
        arrivalDate: m.arrivalDate,
        source: m.source,
        isCachedFallback: m.isCachedFallback,
      })),
      upcomingSchemes: schemes.map((s) => ({
        title: language === 'kn' ? s.titleKn : s.titleEn,
        deadlineDate: s.deadlineDate,
      })),
    };

    const res = await askGroundedAssistant({
      question: clean,
      language,
      context: groundedContext,
    });

    if (!res.ok) {
      setErrorMsg(res.error);
      setPhase('error');
      const errChatMsg: ChatMessage = {
        id: `chat-e-${Date.now()}`,
        ownerKey: account.ownerKey,
        role: 'assistant',
        text: `⚠️ ${res.error}`,
        language,
        createdAt: new Date().toISOString(),
      };
      onSaveHistory([...nextWithUser, errChatMsg]);
      return;
    }

    const assistantMsg: ChatMessage = {
      id: `chat-a-${Date.now()}`,
      ownerKey: account.ownerKey,
      role: 'assistant',
      text: res.answer,
      language,
      createdAt: new Date().toISOString(),
    };
    onSaveHistory([...nextWithUser, assistantMsg]);
    speakResponse(res.answer);
  };

  const handleToggleMic = async () => {
    if (phase === 'listening') {
      cleanupRecognition();
      if (partialTranscript.trim()) {
        void submitQuestion(partialTranscript);
      } else {
        setPhase('idle');
      }
      return;
    }

    stopSpeechOutput();
    setErrorMsg('');

    if (Capacitor.isNativePlatform()) {
      try {
        const { available } = await NativeSpeechRecognition.available();
        if (!available) {
          setErrorMsg("Android speech service not available. Check Google app / Speech Services.");
          setPhase('error');
          return;
        }
        const perms = await NativeSpeechRecognition.requestPermissions();
        if (perms.speechRecognition !== 'granted') {
          setErrorMsg("Microphone permission denied. Enable it in Android App Settings.");
          setPhase('error');
          return;
        }
        setPartialTranscript('');
        setPhase('listening');
        const result = await NativeSpeechRecognition.start({
          language: language === 'kn' ? 'kn-IN' : 'en-IN',
          maxResults: 1,
          prompt: language === 'kn' ? 'ಈಗ ಮಾತನಾಡಿ...' : 'Speak now...',
          partialResults: false,
          popup: true,
        });
        const spoken = result.matches?.[0]?.trim() || '';
        if (spoken) {
          setPartialTranscript(spoken);
          void submitQuestion(spoken);
        } else {
          setPhase('idle');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorMsg(`Speech error: ${msg}`);
        setPhase('error');
      }
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => MinimalSpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => MinimalSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechCtor) {
      setErrorMsg(t(language, 'voiceMicUnsupported'));
      setPhase('error');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = language === 'kn' ? 'kn-IN' : 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;

      let latestText = '';
      rec.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0].transcript;
        }
        latestText = combined.trim();
        setPartialTranscript(latestText);
      };

      rec.onerror = (ev) => {
        cleanupRecognition();
        if (ev.error === 'no-speech') {
          setErrorMsg(t(language, 'voiceNoSpeech'));
        } else {
          setErrorMsg(t(language, 'voiceMicUnsupported'));
        }
        setPhase('error');
      };

      rec.onend = () => {
        cleanupRecognition();
        if (latestText.trim()) {
          void submitQuestion(latestText);
        } else {
          setPhase((p) => (p === 'listening' ? 'idle' : p));
        }
      };

      recognitionRef.current = rec;
      setPartialTranscript('');
      setPhase('listening');
      rec.start();
    } catch {
      setErrorMsg(t(language, 'voiceMicUnsupported'));
      setPhase('error');
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedQuery.trim() || phase === 'thinking') return;
    void submitQuestion(typedQuery);
  };

  const quickPrompts =
    language === 'kn'
      ? [
          'ಇಂದು ಸಿಂಪಡಣೆಗೆ ಹವಾಮಾನ ಹೇಗಿದೆ?',
          'ನನ್ನ ಬೆಳೆಗಳ ಇತ್ತೀಚಿನ ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ಎಷ್ಟು?',
          'ಮುಂದಿನ ಸರ್ಕಾರಿ ಯೋಜನೆಯ ಕೊನೆಯ ದಿನಾಂಕ ಯಾವುದು?',
        ]
      : [
          'Is today good for spraying based on local weather?',
          'What are the latest cached Market Prices for my crops?',
          'Which government scheme deadline is coming up next?',
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(language, 'voiceTitle')}
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl border border-[#DDE5DE] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Top Sheet Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5ECE6]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1B5E20] text-white flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-[#111827] truncate">
                {t(language, 'voiceTitle')}
              </h2>
              <p className="text-xs text-[#526058]">
                {language === 'kn' ? 'ಕನ್ನಡ (kn-IN)' : 'English (en-IN)'} · {account.location.town}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Voice Assistant"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Voice Interaction Area */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* Mic Center Stage with Visual States */}
          <div className="bg-[#F2F7F2] border border-[#D4E4D6] rounded-2xl p-5 flex flex-col items-center text-center gap-3">
            <div className="relative flex items-center justify-center">
              {phase === 'listening' && (
                <span className="absolute inset-0 rounded-full bg-[#1B5E20]/25 animate-mic-ripple" />
              )}
              <button
                type="button"
                onClick={handleToggleMic}
                disabled={phase === 'thinking'}
                aria-label={
                  phase === 'listening' ? t(language, 'voiceStopMicBtn') : t(language, 'voiceStartMicBtn')
                }
                className={`relative z-10 w-18 h-18 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
                  phase === 'listening'
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#1B5E20] hover:bg-[#144818] text-white'
                } disabled:opacity-60`}
              >
                {phase === 'thinking' ? (
                  <Loader2 className="w-7 h-7 animate-spin" />
                ) : phase === 'listening' ? (
                  <MicOff className="w-7 h-7" />
                ) : (
                  <Mic className="w-7 h-7" />
                )}
              </button>
            </div>

            <div className="space-y-1">
              <p className="text-sm font-bold text-[#111827]">
                {phase === 'listening'
                  ? t(language, 'voiceStateListening')
                  : phase === 'thinking'
                    ? t(language, 'voiceStateThinking')
                    : phase === 'speaking'
                      ? t(language, 'voiceStateSpeaking')
                      : t(language, 'voiceStateIdle')}
              </p>

              {partialTranscript && (
                <p className="text-sm text-[#1B5E20] font-semibold">“{partialTranscript}”</p>
              )}
            </div>

            {phase === 'speaking' && (
              <button
                type="button"
                onClick={stopSpeechOutput}
                className="min-h-[42px] px-4 rounded-xl bg-[#111827] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <VolumeX className="w-4 h-4" />
                <span>{t(language, 'voiceMuteStopBtn')}</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-medium text-[#991B1B] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Quick Grounded Prompts */}
          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={phase === 'thinking'}
                onClick={() => void submitQuestion(qp)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#CBD5CD] bg-white hover:bg-[#ECFDF3] text-xs font-semibold text-[#1F2937] text-left transition-colors"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Conversation History (Offline Saved per Farmer) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#526058]">
                {t(language, 'voiceHistoryTitle')}
              </h3>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSaveHistory([])}
                  className="text-xs font-semibold text-[#991B1B] hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t(language, 'voiceClearHistoryBtn')}</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[#6B7280] py-2">
                {language === 'kn'
                  ? 'ನಿಮ್ಮ ಸಂಭಾಷಣೆಗಳು ಆಫ್‌ಲೈನ್ ವೀಕ್ಷಣೆಗಾಗಿ ಇಲ್ಲಿ ಉಳಿಯುತ್ತವೆ.'
                  : 'Your recent Q&A will be saved here for offline viewing.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {history.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#1B5E20] text-white ml-8'
                        : 'bg-[#F8FAF8] border border-[#DDE5DE] text-[#111827] mr-6'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => speakResponse(msg.text)}
                        className="mt-2 text-xs font-bold text-[#1B5E20] inline-flex items-center gap-1 hover:underline"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{language === 'kn' ? 'ಕೇಳಿ' : 'Listen'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RSK Safety Note */}
          <div className="rounded-xl bg-[#F8FAF8] border border-[#E5ECE6] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#4B5563]">
            <ShieldAlert className="w-4 h-4 text-[#1B5E20] shrink-0 mt-0.5" />
            <span>{t(language, 'voiceSafetyNote')}</span>
          </div>
        </div>

        {/* Text Input Fallback Footer */}
        <form
          onSubmit={handleTextSubmit}
          className="p-4 border-t border-[#E5ECE6] bg-white flex items-center gap-2"
        >
          <input
            type="text"
            value={typedQuery}
            onChange={(e) => setTypedQuery(e.target.value)}
            placeholder={t(language, 'voiceTypePlaceholder')}
            aria-label={t(language, 'voiceTypePlaceholder')}
            disabled={phase === 'thinking'}
            className="flex-1 min-h-[48px] px-4 rounded-xl border border-[#CBD5CD] text-base focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
          />
          <button
            type="submit"
            disabled={phase === 'thinking' || !typedQuery.trim()}
            className="min-h-[48px] px-4 rounded-xl bg-[#1B5E20] hover:bg-[#144818] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>{t(language, 'voiceSendBtn')}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
