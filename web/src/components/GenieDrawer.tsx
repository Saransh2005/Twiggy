import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { ChatMessageUI, DishItem, OrderPreviewUI, RestaurantCardData, ToolTrace } from '../types';

const SUGGESTED_PROMPTS = [
  'Find spicy veg food under ₹300',
  'Show me the best biryani nearby',
  'Something healthy for lunch',
  'Find peanut-free food',
  'Order my usual meal',
];

interface GenieDrawerProps {
  open: boolean;
  onClose: () => void;
  messages: ChatMessageUI[];
  isStreaming: boolean;
  restaurants: RestaurantCardData[];
  onSendMessage: (text: string) => void;
  onAddDishToCart: (dishId: string) => Promise<void>;
  onOpenCart: () => void;
  voiceOut: boolean;
  onToggleVoiceOut: () => void;
}

export function GenieDrawer({
  open,
  onClose,
  messages,
  isStreaming,
  restaurants,
  onSendMessage,
  onAddDishToCart,
  onOpenCart,
  voiceOut,
  onToggleVoiceOut,
}: GenieDrawerProps) {
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && !minimized) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open, minimized]);

  function toggleVoiceInput() {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Voice input is supported in Chrome/Edge.');
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec = new (SpeechRec as any)();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    setIsListening(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      setInput(e.results[0][0].transcript);
      setIsListening(false);
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    rec.start();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 40 }}
          transition={{ type: 'spring', stiffness: 340, damping: 32 }}
          className={`fixed z-50 bg-white shadow-2xl border border-neutral-200 flex flex-col overflow-hidden ${
            minimized
              ? 'bottom-4 right-4 w-80 h-16 rounded-2xl'
              : 'inset-0 sm:inset-auto sm:top-4 sm:bottom-4 sm:right-4 sm:w-[450px] sm:rounded-3xl'
          }`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#171717] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-[#E63946] to-[#FF5A1F] flex items-center justify-center shadow-sm">
                <Sparkles className="w-4 h-4 text-white" />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#0F9F6E] ring-2 ring-[#171717]" />
              </div>
              <div>
                <div className="font-display font-bold text-sm leading-tight">Twiggy Genie AI</div>
                <div className="text-[11px] text-neutral-400">Online • Powered by MCP</div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={onToggleVoiceOut}
                className="p-2 rounded-xl hover:bg-white/10 text-neutral-300"
                title="Toggle voice output"
              >
                {voiceOut ? <Volume2 className="w-4 h-4 text-[#FF5A1F]" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setMinimized(!minimized)}
                className="hidden sm:inline-flex p-2 rounded-xl hover:bg-white/10 text-neutral-300"
                title={minimized ? 'Expand' : 'Minimise'}
              >
                <Minimize2 className="w-4 h-4" />
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-xl hover:bg-white/10 text-neutral-300"
                aria-label="Close Genie"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!minimized && (
            <>
              {/* Chat Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F8F8F8]">
                {messages.map((m) => {
                  const recItems = extractRecommendedDishes(m.toolTraces, restaurants);
                  const preview = extractLatestPreview(m.toolTraces);

                  return (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      {m.role === 'assistant' && (
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#E63946] to-[#FF5A1F] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                      )}

                      <div
                        className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'bg-[#E63946] text-white rounded-br-xs shadow-xs'
                            : 'bg-white border border-neutral-200/80 text-[#171717] rounded-bl-xs shadow-xs'
                        }`}
                      >
                        {/* Live running tools */}
                        {m.pendingTools && m.pendingTools.length > 0 && (
                          <div className="mb-2 space-y-1">
                            {m.pendingTools.map((pt, idx) => (
                              <div
                                key={idx}
                                className="text-[11px] text-[#FF5A1F] font-medium flex items-center gap-1.5"
                              >
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Running <code>{pt.name}</code>...
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Completed MCP Tool Traces */}
                        {m.toolTraces && m.toolTraces.length > 0 && <ToolTraceList traces={m.toolTraces} />}

                        <div className="whitespace-pre-wrap">{m.content || (isStreaming ? 'Thinking...' : '')}</div>

                        {/* Interactive Dish Recommendation Cards inside Chat */}
                        {recItems.length > 0 && (
                          <div className="mt-3 space-y-2 border-t border-neutral-100 pt-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#777777]">
                              Recommended for you
                            </div>
                            {recItems.slice(0, 3).map(({ dish, restaurantName, thumb }) => (
                              <div
                                key={dish.id}
                                className="flex items-center gap-2.5 p-2 rounded-xl bg-[#F8F8F8] border border-neutral-200/70"
                              >
                                <div className="w-11 h-11 rounded-lg overflow-hidden bg-rose-100 shrink-0">
                                  {thumb && (
                                    <img src={thumb} alt={dish.name} className="w-full h-full object-cover" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="font-semibold text-[#171717] truncate">{dish.name}</div>
                                  <div className="text-[10px] text-[#777777] truncate">
                                    {restaurantName} • ₹{dish.price} • {dish.eta_minutes}m • ★ {dish.rating}
                                  </div>
                                  <div className="text-[10px] text-[#0F9F6E] inline-flex items-center gap-0.5 font-medium">
                                    <ShieldCheck className="w-2.5 h-2.5" /> Safe
                                  </div>
                                </div>
                                <button
                                  onClick={() => onAddDishToCart(dish.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white text-[#E63946] border border-rose-200 hover:bg-[#E63946] hover:text-white text-[11px] font-bold flex items-center gap-0.5 shrink-0 transition cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" /> Add
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Rich Order Confirmation Card inside Chat */}
                        {preview && (
                          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
                            <div className="font-bold text-xs text-emerald-900">
                              Ready to place your order?
                            </div>
                            <div className="text-[11px] text-neutral-700 space-y-0.5">
                              {preview.items.map((i) => (
                                <div key={i.dish_id} className="flex justify-between">
                                  <span>
                                    {i.quantity}× {i.dish_name}
                                  </span>
                                  <span className="font-semibold">₹{i.price * i.quantity}</span>
                                </div>
                              ))}
                              <div className="border-t border-emerald-200/80 pt-1 mt-1 flex justify-between font-bold text-[#171717]">
                                <span>Total (ETA ~{preview.estimated_eta_minutes}m)</span>
                                <span>₹{preview.total_amount}</span>
                              </div>
                              <div className="text-[10px] text-[#777777] pt-0.5">
                                Deliver to: {preview.delivery_address}
                              </div>
                            </div>
                            <div className="flex gap-2 pt-1">
                              <button
                                onClick={() => onSendMessage('yes')}
                                className="flex-1 py-1.5 rounded-lg bg-[#0F9F6E] hover:bg-emerald-700 text-white font-semibold text-[11px] transition cursor-pointer"
                              >
                                Confirm Order
                              </button>
                              <button
                                onClick={onOpenCart}
                                className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-[#171717] font-semibold text-[11px] hover:bg-neutral-50 transition cursor-pointer"
                              >
                                Modify Cart
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {/* Suggested Prompts */}
              <div className="px-3 py-2 bg-white border-t border-neutral-100 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {SUGGESTED_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    onClick={() => onSendMessage(qp)}
                    className="text-[11px] whitespace-nowrap px-3 py-1.5 rounded-full bg-[#F8F8F8] hover:bg-rose-50 text-[#171717] hover:text-[#E63946] border border-neutral-200/80 font-medium transition cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!input.trim() || isStreaming) return;
                  onSendMessage(input.trim());
                  setInput('');
                }}
                className="p-3 bg-white border-t border-neutral-200 flex items-center gap-2 shrink-0"
              >
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  className={`p-2.5 rounded-xl border transition ${
                    isListening
                      ? 'bg-[#E63946] text-white border-[#E63946] animate-pulse'
                      : 'bg-[#F8F8F8] text-[#777777] border-neutral-200 hover:text-[#171717]'
                  }`}
                  title="Voice input"
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask in English or Hinglish..."
                  className="flex-1 bg-[#F8F8F8] border border-neutral-200/80 rounded-xl px-3.5 py-2.5 text-xs text-[#171717] focus:outline-none focus:border-[#E63946]/50 focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={isStreaming}
                  className="p-2.5 rounded-xl bg-[#E63946] hover:bg-[#d12f3b] disabled:opacity-50 text-white transition cursor-pointer"
                  aria-label="Send message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function extractRecommendedDishes(
  traces: ToolTrace[] | undefined,
  restaurants: RestaurantCardData[]
): Array<{ dish: DishItem; restaurantName: string; thumb: string | null }> {
  if (!traces) return [];
  const items: Array<{ dish: DishItem; restaurantName: string; thumb: string | null }> = [];
  const seen = new Set<string>();
  const restImgMap = new Map(restaurants.map((r) => [r.id, r.image_url || null]));

  for (const t of traces) {
    if (t.isError || !t.result || typeof t.result !== 'object') continue;
    const res = t.result as Record<string, unknown>;
    if (t.name === 'search_restaurants' && Array.isArray(res.restaurants)) {
      for (const r of res.restaurants as RestaurantCardData[]) {
        for (const d of r.sample_matching_dishes || []) {
          if (!seen.has(d.id)) {
            seen.add(d.id);
            items.push({
              dish: d,
              restaurantName: r.name,
              thumb: r.image_url || restImgMap.get(r.id) || null,
            });
          }
        }
      }
    } else if (t.name === 'get_menu' && Array.isArray(res.dishes)) {
      const rest = res.restaurant as RestaurantCardData | undefined;
      for (const d of res.dishes as DishItem[]) {
        if (!seen.has(d.id)) {
          seen.add(d.id);
          items.push({
            dish: d,
            restaurantName: rest?.name || d.restaurant_id,
            thumb: restImgMap.get(d.restaurant_id) || null,
          });
        }
      }
    }
  }
  return items;
}

function extractLatestPreview(traces?: ToolTrace[]): OrderPreviewUI | null {
  if (!traces) return null;
  for (let i = traces.length - 1; i >= 0; i--) {
    const t = traces[i];
    if (t.name === 'preview_order' && !t.isError && t.result && typeof t.result === 'object') {
      return t.result as OrderPreviewUI;
    }
    if (t.name === 'place_order' && !t.isError) {
      return null;
    }
  }
  return null;
}

function ToolTraceList({ traces }: { traces: ToolTrace[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-2.5 rounded-xl bg-[#F8F8F8] border border-neutral-200/80 text-[11px]">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-2.5 py-1.5 flex items-center justify-between text-[#171717] hover:text-[#E63946] transition"
      >
        <span className="flex items-center gap-1.5 font-semibold">
          <Wrench className="w-3 h-3 text-[#FF5A1F]" />
          {traces.length} MCP tool{traces.length > 1 ? 's' : ''} executed
        </span>
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div className="px-2.5 pb-2 space-y-1.5 border-t border-neutral-200/80 pt-1.5 font-mono text-[10px]">
          {traces.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-2">
              <span className={`truncate ${t.isError ? 'text-[#E63946]' : 'text-[#0F9F6E]'}`}>
                {t.isError ? (
                  <XCircle className="w-3 h-3 inline mr-1" />
                ) : (
                  <CheckCircle2 className="w-3 h-3 inline mr-1" />
                )}
                {t.name}({JSON.stringify(t.args)})
              </span>
              <span className="text-[#777777] shrink-0">{t.durationMs}ms</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
