import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { motion } from 'framer-motion';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { UserProfile } from '../types';

interface GeocodedPlace {
  display_name: string;
  city: string;
  lat: number;
  lng: number;
}

const CITY_PRESETS: Array<{ city: string; address: string; lat: number; lng: number }> = [
  { city: 'Bengaluru', address: '100 Feet Road, Indiranagar, Bengaluru', lat: 12.9716, lng: 77.5946 },
  { city: 'Mumbai', address: 'Bandra West, Mumbai', lat: 19.076, lng: 72.8777 },
  { city: 'Delhi', address: 'Connaught Place, New Delhi', lat: 28.6139, lng: 77.209 },
  { city: 'Hyderabad', address: 'Jubilee Hills, Hyderabad', lat: 17.385, lng: 78.4867 },
  { city: 'Chennai', address: 'T. Nagar, Chennai', lat: 13.0827, lng: 80.2707 },
  { city: 'Pune', address: 'Koregaon Park, Pune', lat: 18.5204, lng: 73.8567 },
];

interface LocationPickerModalProps {
  user: UserProfile;
  token: string;
  onClose: () => void;
  onConfirmLocation: (patch: Partial<UserProfile>) => Promise<void>;
}

export function LocationPickerModal({
  user,
  token,
  onClose,
  onConfirmLocation,
}: LocationPickerModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodedPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selected, setSelected] = useState<GeocodedPlace>({
    display_name: user.address,
    city: user.city,
    lat: user.lat ?? 19.076,
    lng: user.lng ?? 72.8777,
  });

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [selected.lat, selected.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: 'twiggy-map-pin',
      html: `<div style="width:32px;height:32px;border-radius:9999px;background:#E63946;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#fff;"></div></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const marker = L.marker([selected.lat, selected.lng], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map);

    async function handlePinMove(lat: number, lng: number) {
      setSelected((prev) => ({ ...prev, lat, lng, display_name: 'Fetching address...' }));
      try {
        const res = await fetch(`/api/live/reverse-geocode?lat=${lat}&lng=${lng}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.place) setSelected(data.place);
        }
      } catch {
        setSelected((prev) => ({
          ...prev,
          lat,
          lng,
          display_name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        }));
      }
    }

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      handlePinMove(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      handlePinMove(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  function moveMapTo(place: GeocodedPlace) {
    setSelected(place);
    setResults([]);
    if (mapRef.current && markerRef.current) {
      mapRef.current.setView([place.lat, place.lng], 14, { animate: true });
      markerRef.current.setLatLng([place.lat, place.lng]);
    }
  }

  async function handleSearch(q: string) {
    setQuery(q);
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/live/geocode?q=${encodeURIComponent(q)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setResults(data.places || []);
      }
    } finally {
      setSearching(false);
    }
  }

  function detectGps() {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`/api/live/reverse-geocode?lat=${latitude}&lng=${longitude}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = await res.json();
            if (data.place) moveMapTo(data.place);
          }
        } finally {
          setDetecting(false);
        }
      },
      () => {
        setDetecting(false);
        alert('Could not access GPS location. You can click anywhere on the map or search an address.');
      }
    );
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onConfirmLocation({
        address: selected.display_name,
        city: selected.city,
        lat: selected.lat,
        lng: selected.lng,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#E63946]" />
            <div>
              <h2 className="font-display font-bold text-base text-[#171717]">
                Select Delivery Location
              </h2>
              <p className="text-[11px] text-[#777777]">
                Search any address or click / drag the pin on the map
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-neutral-100 text-[#777777]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + GPS */}
        <div className="p-4 space-y-3 border-b border-neutral-100">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <div className="flex items-center bg-[#F8F8F8] border border-neutral-200 rounded-xl px-3 py-2.5">
                <Search className="w-4 h-4 text-[#777777] mr-2 shrink-0" />
                <input
                  value={query}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Search area, street, landmark, or city (e.g. Bandra, Indiranagar, Noida)..."
                  className="w-full bg-transparent text-xs text-[#171717] focus:outline-none"
                />
                {searching && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E63946]" />}
              </div>

              {results.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-neutral-200 rounded-2xl shadow-xl z-[1000] max-h-52 overflow-y-auto divide-y divide-neutral-100">
                  {results.map((r, i) => (
                    <button
                      key={i}
                      onClick={() => moveMapTo(r)}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-[#F8F8F8] text-xs flex items-start gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#E63946] shrink-0 mt-0.5" />
                      <span className="text-[#171717] line-clamp-2">{r.display_name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={detectGps}
              disabled={detecting}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-[#E63946] text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer"
            >
              {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Use GPS</span>
            </button>
          </div>

          {/* Quick Cities */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {CITY_PRESETS.map((p) => (
              <button
                key={p.city}
                onClick={() =>
                  moveMapTo({
                    display_name: p.address,
                    city: p.city,
                    lat: p.lat,
                    lng: p.lng,
                  })
                }
                className={`px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap transition cursor-pointer ${
                  selected.city.toLowerCase() === p.city.toLowerCase()
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-white text-[#777777] border-neutral-200 hover:border-neutral-300'
                }`}
              >
                {p.city}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Map */}
        <div className="relative h-64 sm:h-72 w-full bg-neutral-100">
          <div ref={mapContainerRef} className="w-full h-full z-0" />
        </div>

        {/* Footer */}
        <div className="p-4 bg-[#FFFDFC] border-t border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#E63946]">
              {selected.city} ({selected.lat.toFixed(4)}, {selected.lng.toFixed(4)})
            </div>
            <div className="text-xs text-[#171717] font-medium truncate">{selected.display_name}</div>
          </div>

          <button
            disabled={saving}
            onClick={handleSave}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#E63946] hover:bg-[#d12f3b] text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
          >
            {saving ? 'Updating...' : 'Confirm Location'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
