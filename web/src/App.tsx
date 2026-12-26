import React, { useEffect, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { Eye, EyeOff, Sparkles } from 'lucide-react';
import {
  CartState,
  ChatMessageUI,
  DietType,
  FilterState,
  LiveWeatherUI,
  MongoStatusUI,
  OrderUI,
  RestaurantCardData,
  ToolTrace,
  UserProfile,
} from './types';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { CategoryStrip } from './components/CategoryStrip';
import { FilterBar } from './components/FilterBar';
import { RestaurantSections } from './components/RestaurantSections';
import { RestaurantModal } from './components/RestaurantModal';
import { GenieDrawer } from './components/GenieDrawer';
import { CartDrawer } from './components/CartDrawer';
import { ToastContainer, ToastMessage } from './components/Toast';
import { LocationPickerModal } from './components/LocationPickerModal';
import { ProfileModal } from './components/ProfileModal';
import { GroupOrderModal } from './components/GroupOrderModal';

const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
const ALL_ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const CUISINES = ['South Indian', 'North Indian', 'Biryani', 'Chinese', 'Street Food', 'Desserts', 'Healthy'];

const INITIAL_FILTERS: FilterState = {
  query: '',
  category: '',
  vegOnly: false,
  dietOverride: null,
  maxPrice: null,
  minRating: null,
  maxEta: null,
  peanutFree: false,
  spicyOnly: false,
  cuisine: '',
};

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('twiggy_token'));
  const [user, setUser] = useState<UserProfile | null>(null);
  const [mongoStatus, setMongoStatus] = useState<MongoStatusUI | null>(null);

  // Auth & Onboarding State
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('demo@twiggy.in');
  const [password, setPassword] = useState('twiggy123');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [signupCity, setSignupCity] = useState('Bengaluru');
  const [signupDiet, setSignupDiet] = useState<DietType>('veg');
  const [signupAllergens, setSignupAllergens] = useState<string[]>([]);
  const [signupBudget, setSignupBudget] = useState(500);
  const [signupCuisines, setSignupCuisines] = useState<string[]>(['South Indian', 'Biryani']);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Discovery & Filters
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [restaurants, setRestaurants] = useState<RestaurantCardData[]>([]);
  const [weather, setWeather] = useState<LiveWeatherUI | null>(null);
  const [loadingRestaurants, setLoadingRestaurants] = useState(false);
  const [activeRestaurant, setActiveRestaurant] = useState<RestaurantCardData | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('twiggy_favorites') || '[]');
    } catch {
      return [];
    }
  });

  // Drawers & Modals
  const [genieOpen, setGenieOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [groupOrderId, setGroupOrderId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('group');
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Cart & Orders
  const [cart, setCart] = useState<CartState>({
    items: [],
    restaurant_id: null,
    restaurant_name: null,
    total_amount: 0,
    estimated_eta_minutes: null,
  });
  const [orders, setOrders] = useState<OrderUI[]>([]);

  // Genie Chat
  const [messages, setMessages] = useState<ChatMessageUI[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hey! I'm Genie. Tell me what you're craving today.\n\nI'll find food that matches your taste, budget, dietary preferences and delivery time.",
    },
  ]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);

  function pushToast(type: 'success' | 'error', text: string) {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }

  useEffect(() => {
    if (!token) return;
    fetchMe(token);
    fetchCart(token);
    fetchOrders(token);
  }, [token]);

  useEffect(() => {
    if (!token || !user) return;
    fetchRestaurants();
  }, [
    token,
    user?.city,
    user?.lat,
    user?.lng,
    user?.diet,
    user?.allergens.join(','),
    filters.query,
    filters.category,
    filters.vegOnly,
    filters.maxPrice,
    filters.minRating,
    filters.maxEta,
    filters.peanutFree,
    filters.spicyOnly,
    filters.cuisine,
  ]);

  useEffect(() => {
    if (!token || !user) return;
    fetch(`/api/live/weather?city=${encodeURIComponent(user.city)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.weather) setWeather(data.weather);
      })
      .catch(() => {});
  }, [token, user?.city]);

  // Real SSE live order tracking
  useEffect(() => {
    if (!token) return;
    const active = orders.find((o) => !['DELIVERED', 'CANCELLED'].includes(o.status));
    if (!active) return;

    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/orders/${active.id}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const blocks = buf.split('\n\n');
          buf = blocks.pop() || '';
          for (const block of blocks) {
            const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
            if (dataLine) {
              const payload = JSON.parse(dataLine.slice(6));
              if (payload.order) {
                setOrders((prev) => prev.map((o) => (o.id === payload.order.id ? payload.order : o)));
              }
            }
          }
        }
      } catch {
        // aborted
      }
    })();
    return () => controller.abort();
  }, [token, orders.map((o) => `${o.id}:${o.status}`).join(',')]);

  async function fetchMe(t: string) {
    const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${t}` } });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      if (data.mongo) setMongoStatus(data.mongo);
      if (Array.isArray(data.user?.favorites) && data.user.favorites.length > 0) {
        setFavorites(data.user.favorites);
      }
    } else {
      localStorage.removeItem('twiggy_token');
      setToken(null);
    }
  }

  async function fetchRestaurants() {
    if (!token) return;
    setLoadingRestaurants(true);
    const params = new URLSearchParams({ limit: '40' });
    const q = filters.query.trim() || filters.category;
    if (q) params.set('query', q);
    if (filters.cuisine) params.set('cuisine', filters.cuisine);
    if (filters.vegOnly) params.set('veg_only', 'true');
    if (filters.maxPrice) params.set('max_price', String(filters.maxPrice));
    if (filters.minRating) params.set('min_rating', String(filters.minRating));
    if (filters.maxEta) params.set('max_eta_minutes', String(filters.maxEta));
    if (filters.peanutFree) params.set('exclude_allergen', 'peanut');
    if (filters.spicyOnly) params.set('min_spice', '3');

    try {
      const res = await fetch(`/api/restaurants?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRestaurants(data.restaurants || []);
      }
    } finally {
      setLoadingRestaurants(false);
    }
  }

  async function fetchCart(t: string) {
    const res = await fetch('/api/cart', { headers: { Authorization: `Bearer ${t}` } });
    if (res.ok) setCart(await res.json());
  }

  async function fetchOrders(t: string) {
    const res = await fetch('/api/orders', { headers: { Authorization: `Bearer ${t}` } });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
  }

  async function submitAuth(mode: 'login' | 'signup', overrideEmail?: string, overridePassword?: string) {
    setAuthError('');
    setAuthLoading(true);
    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    const body =
      mode === 'login'
        ? { email: overrideEmail ?? email, password: overridePassword ?? password }
        : {
            email,
            password,
            name: name || 'Twiggy User',
            city: signupCity,
            diet: signupDiet,
            allergens: signupAllergens,
            budget: Number(signupBudget) || 500,
            favorite_cuisines: signupCuisines,
          };
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let data: { error?: string; token?: string; user?: UserProfile; mongo?: MongoStatusUI } = {};
      try {
        data = JSON.parse(text);
      } catch {
        setAuthError(`Server returned ${res.status}: ${text.slice(0, 120)}`);
        return;
      }
      if (!res.ok || !data.token || !data.user) {
        setAuthError(data.error || `Authentication failed (${res.status})`);
        return;
      }
      localStorage.setItem('twiggy_token', data.token);
      setToken(data.token);
      setUser(data.user);
      if (data.mongo) setMongoStatus(data.mongo);
      if (Array.isArray(data.user.favorites)) setFavorites(data.user.favorites);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('twiggy_token');
    setToken(null);
    setUser(null);
    setProfileOpen(false);
  }

  async function updateProfile(patch: Partial<UserProfile>) {
    if (!token) return;
    const res = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      if (data.mongo) setMongoStatus(data.mongo);
      pushToast('success', 'Profile saved');
    }
  }

  async function addDishToCart(dishId: string) {
    if (!token) return;
    const res = await fetch('/api/cart/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dish_id: dishId, quantity: 1 }),
    });
    const data = await res.json();
    if (!res.ok) {
      pushToast('error', data.error || 'Could not add dish');
      throw new Error(data.error || 'Could not add dish');
    }
    setCart(data);
    pushToast('success', 'Added to your cart');
  }

  async function updateQty(dishId: string, qty: number) {
    if (!token) return;
    const res = await fetch(`/api/cart/items/${dishId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ quantity: qty }),
    });
    if (res.ok) setCart(await res.json());
  }

  async function clearCartAction() {
    if (!token) return;
    const res = await fetch('/api/cart', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setCart(await res.json());
      pushToast('success', 'Cart cleared');
    }
  }

  async function cancelOrderAction(orderId: string) {
    if (!token) return;
    const res = await fetch(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
      pushToast('success', `Order ${orderId} cancelled`);
    }
  }

  async function reorderAction(orderId: string) {
    if (!token) return;
    const res = await fetch(`/api/orders/${orderId}/reorder`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setCart(data.cart);
      setCartOpen(true);
      pushToast('success', 'Items added to your cart for reorder');
    }
  }

  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(next);
    localStorage.setItem('twiggy_favorites', JSON.stringify(next));
    void updateProfile({ favorites: next });
  }

  async function sendGenieMessage(text: string) {
    if (!text || !token || isStreaming) return;
    const userMsg: ChatMessageUI = { id: `u_${Date.now()}`, role: 'user', content: text };
    const assistantId = `a_${Date.now()}`;
    const nextHistory = [...messages, userMsg];

    setMessages([
      ...nextHistory,
      { id: assistantId, role: 'assistant', content: '', toolTraces: [], pendingTools: [] },
    ]);
    setIsStreaming(true);

    try {
      const res = await fetch('/api/chat?stream=true', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => m.id !== 'welcome')
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.body) throw new Error('No stream');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split('\n\n');
        buf = events.pop() || '';

        for (const raw of events) {
          const lines = raw.split('\n');
          const eventName = lines.find((l) => l.startsWith('event: '))?.slice(7);
          const dataStr = lines.find((l) => l.startsWith('data: '))?.slice(6);
          if (!eventName || !dataStr) continue;
          const data = JSON.parse(dataStr);

          if (eventName === 'tool_start') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, pendingTools: [...(m.pendingTools || []), { name: data.name, args: data.args }] }
                  : m
              )
            );
          } else if (eventName === 'tool_result') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      pendingTools: (m.pendingTools || []).filter((p) => p.name !== data.name),
                      toolTraces: [...(m.toolTraces || []), data as ToolTrace],
                    }
                  : m
              )
            );
          } else if (eventName === 'token') {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + data.text } : m))
            );
          } else if (eventName === 'cart') {
            setCart(data);
          } else if (eventName === 'done') {
            setCart(data.cart);
            fetchOrders(token);
            if (voiceOut && 'speechSynthesis' in window) {
              const utter = new SpeechSynthesisUtterance(data.reply.replace(/\*\*/g, ''));
              window.speechSynthesis.speak(utter);
            }
          }
        }
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: `Error: ${err instanceof Error ? err.message : 'Failed to reach Genie'}` }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  }

  if (!token || !user) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-gradient-to-br from-[#FFF5F2] via-[#FFFDFC] to-orange-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className={`w-full ${authMode === 'signup' ? 'max-w-lg' : 'max-w-md'} bg-white border border-neutral-200/80 rounded-3xl p-7 shadow-xl`}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#E63946] to-[#FF5A1F] flex items-center justify-center shadow-md">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#171717] tracking-tight">
                  Twiggy Genie
                </h1>
                <p className="text-xs text-[#777777]">AI-powered food discovery &amp; MCP ordering</p>
              </div>
            </div>

            <div className="flex gap-2 mb-5 bg-[#F8F8F8] p-1 rounded-xl">
              <button
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 py-2 text-xs rounded-lg font-semibold transition cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#777777]'
                }`}
              >
                Log in
              </button>
              <button
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError('');
                  setEmail('');
                  setPassword('');
                }}
                className={`flex-1 py-2 text-xs rounded-lg font-semibold transition cursor-pointer ${
                  authMode === 'signup' ? 'bg-white text-[#171717] shadow-xs' : 'text-[#777777]'
                }`}
              >
                Create Personalized Profile
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitAuth(authMode);
              }}
              className="space-y-3.5"
            >
              {authMode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3.5 py-2.5 text-sm"
                  />
                  <select
                    value={signupCity}
                    onChange={(e) => setSignupCity(e.target.value)}
                    className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3.5 py-2.5 text-sm"
                  >
                    {CITIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              )}

              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3.5 py-2.5 text-sm"
              />

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password (min 4 chars)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3.5 py-2.5 pr-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#777777]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {authMode === 'signup' && (
                <div className="space-y-3 pt-1 border-t border-neutral-100 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[#777777] font-semibold mb-1">Diet</label>
                      <select
                        value={signupDiet}
                        onChange={(e) => setSignupDiet(e.target.value as DietType)}
                        className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2"
                      >
                        <option value="veg">Pure Veg</option>
                        <option value="jain">Jain Friendly</option>
                        <option value="eggetarian">Eggetarian</option>
                        <option value="nonveg">Non-Veg</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#777777] font-semibold mb-1">Default Budget (₹)</label>
                      <input
                        type="number"
                        value={signupBudget}
                        onChange={(e) => setSignupBudget(Number(e.target.value))}
                        className="w-full bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1">Allergens (Optional)</label>
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_ALLERGENS.map((a) => {
                        const active = signupAllergens.includes(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            onClick={() =>
                              setSignupAllergens(
                                active ? signupAllergens.filter((x) => x !== a) : [...signupAllergens, a]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg border capitalize cursor-pointer ${
                              active
                                ? 'bg-rose-50 border-[#E63946] text-[#E63946] font-semibold'
                                : 'bg-[#F8F8F8] border-neutral-200 text-[#777777]'
                            }`}
                          >
                            {a.replace('_', ' ')}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#777777] font-semibold mb-1">Favorite Cuisines</label>
                    <div className="flex flex-wrap gap-1.5">
                      {CUISINES.map((c) => {
                        const active = signupCuisines.includes(c);
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() =>
                              setSignupCuisines(
                                active ? signupCuisines.filter((x) => x !== c) : [...signupCuisines, c]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg border cursor-pointer ${
                              active
                                ? 'bg-[#171717] text-white border-[#171717]'
                                : 'bg-white border-neutral-200 text-[#171717]'
                            }`}
                          >
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {authError && <p className="text-xs text-[#E63946] font-medium">{authError}</p>}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-[#E63946] hover:bg-[#d12f3b] disabled:opacity-60 text-white font-semibold py-3 rounded-xl text-sm shadow-sm transition cursor-pointer"
              >
                {authLoading
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? 'Log in to Twiggy'
                  : 'Create Personalized Account'}
              </button>
            </form>

            {authMode === 'login' && (
              <div className="mt-4 pt-4 border-t border-neutral-100 space-y-2">
                <button
                  type="button"
                  onClick={() => submitAuth('login', 'demo@twiggy.in', 'twiggy123')}
                  className="w-full py-2.5 rounded-xl bg-[#F8F8F8] hover:bg-neutral-200/70 text-[#171717] text-xs font-semibold border border-neutral-200 transition cursor-pointer"
                >
                  One-Click Demo Login (demo@twiggy.in)
                </button>
              </div>
            )}
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  const totalCartItems = cart.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className="min-h-screen bg-[#FFFDFC] text-[#171717]">
        <ToastContainer toasts={toasts} />

        <Navbar
          user={user}
          searchQuery={filters.query}
          onSearchChange={(q) => setFilters((f) => ({ ...f, query: q }))}
          restaurants={restaurants}
          totalCartItems={totalCartItems}
          onOpenCart={() => setCartOpen(true)}
          onOpenLocationPicker={() => setLocationOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onLogout={handleLogout}
        />

        <HeroSection
          user={user}
          restaurants={restaurants}
          weather={weather}
          searchQuery={filters.query}
          onSearchChange={(q) => setFilters((f) => ({ ...f, query: q }))}
          onExploreClick={() => {
            document.getElementById('restaurants-section')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onOpenGenie={() => setGenieOpen(true)}
          onSelectCategory={(cat) => setFilters((f) => ({ ...f, category: cat }))}
        />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8 pb-28">
          <CategoryStrip
            selectedCategory={filters.category}
            onSelectCategory={(cat) => setFilters((f) => ({ ...f, category: cat }))}
            restaurants={restaurants}
          />

          <FilterBar
            filters={filters}
            user={user}
            onChangeFilters={(patch) => setFilters((f) => ({ ...f, ...patch }))}
            onUpdateProfile={updateProfile}
            onReset={() => setFilters(INITIAL_FILTERS)}
          />

          <RestaurantSections
            user={user}
            restaurants={restaurants}
            loading={loadingRestaurants}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onSelectRestaurant={setActiveRestaurant}
            onOpenGenie={() => setGenieOpen(true)}
          />
        </main>

        {/* Floating Genie AI Button */}
        {!genieOpen && (
          <motion.button
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setGenieOpen(true)}
            className="fixed bottom-5 right-5 z-40 px-5 py-3.5 rounded-full bg-gradient-to-r from-[#E63946] to-[#FF5A1F] text-white font-bold text-sm shadow-2xl flex items-center gap-2.5 cursor-pointer"
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white" />
            </span>
            <Sparkles className="w-4 h-4" />
            Ask Genie AI
          </motion.button>
        )}

        <GenieDrawer
          open={genieOpen}
          onClose={() => setGenieOpen(false)}
          messages={messages}
          isStreaming={isStreaming}
          restaurants={restaurants}
          onSendMessage={sendGenieMessage}
          onAddDishToCart={addDishToCart}
          onOpenCart={() => {
            setGenieOpen(false);
            setCartOpen(true);
          }}
          voiceOut={voiceOut}
          onToggleVoiceOut={() => setVoiceOut(!voiceOut)}
        />

        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cart={cart}
          orders={orders}
          restaurants={restaurants}
          token={token}
          onUpdateQty={updateQty}
          onClearCart={clearCartAction}
          onOrderPlaced={(order) => {
            setOrders((prev) => [order, ...prev]);
            fetchCart(token);
            pushToast('success', `Order ${order.id} placed!`);
          }}
          onCancelOrder={cancelOrderAction}
        />

        {activeRestaurant && (
          <RestaurantModal
            restaurant={activeRestaurant}
            token={token}
            cart={cart}
            onClose={() => setActiveRestaurant(null)}
            onAddToCart={addDishToCart}
            onUpdateQty={updateQty}
          />
        )}

        {locationOpen && (
          <LocationPickerModal
            user={user}
            token={token}
            onClose={() => setLocationOpen(false)}
            onConfirmLocation={updateProfile}
          />
        )}

        {profileOpen && (
          <ProfileModal
            user={user}
            token={token}
            mongoStatus={mongoStatus}
            orders={orders}
            restaurants={restaurants}
            favorites={favorites}
            onClose={() => setProfileOpen(false)}
            onUpdateProfile={updateProfile}
            onOpenLocationPicker={() => setLocationOpen(true)}
            onReorder={reorderAction}
            onSelectRestaurant={setActiveRestaurant}
            onLogout={handleLogout}
          />
        )}

        {groupOrderId && (
          <GroupOrderModal
            groupId={groupOrderId}
            token={token}
            restaurants={restaurants}
            onClose={() => {
              setGroupOrderId(null);
              window.history.replaceState({}, '', '/');
            }}
            onImportSuccess={async () => {
              await fetchCart(token);
              setCartOpen(true);
              pushToast('success', 'Imported group items into your cart');
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}
