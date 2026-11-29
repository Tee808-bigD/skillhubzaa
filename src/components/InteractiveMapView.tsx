import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CommunityEvent, YouthService, User } from '../types';
import { BusinessLocationForm } from './BusinessLocationForm';
import {
  Navigation,
  Sliders,
  ShieldCheck,
  Star,
  Compass,
  Building2,
  RotateCcw,
  Calendar,
  Briefcase,
  AlertTriangle,
  X,
  MapPin,
} from 'lucide-react';

interface InteractiveMapViewProps {
  events?: CommunityEvent[];
  services?: YouthService[];
  currentUser?: User;
  onUpdateUser?: (updatedUser: User) => void;
  onSelectEvent?: (event: CommunityEvent) => void;
  onSelectService?: (service: YouthService) => void;
  onOpenProfile?: (username: string) => void;
}

interface MapItem {
  id: string;
  type: 'business' | 'service' | 'event';
  title: string;
  businessName: string;
  ownerName: string;
  username?: string;
  avatar: string;
  category: string;
  rating: number;
  lat: number;
  lng: number;
  address?: string;
  priceText?: string;
  distanceKm?: number | null;
  data: any;
}

type ViewportCommand =
  | { type: 'flyTo'; center: [number, number]; zoom: number; seq: number }
  | { type: 'fitBounds'; points: [number, number][]; seq: number };

const DEFAULT_CENTER: [number, number] = [-26.2041, 28.0473]; // Johannesburg, ZA
const DEFAULT_ZOOM = 11;
const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
};

const createPinDivIcon = (item: MapItem): L.DivIcon => {
  const isEvent = item.type === 'event';
  const rawTitle = item.title || item.businessName || 'Verified Pin';
  const truncatedTitle = escapeHtml(
    rawTitle.length > 20 ? `${rawTitle.substring(0, 18)}...` : rawTitle
  );

  const html = `
    <div class="group cursor-pointer select-none">
      <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black border shadow-lg transition-transform hover:scale-110 active:scale-95 ${
        isEvent
          ? 'bg-purple-950/90 text-purple-300 border-purple-500/50 shadow-purple-500/20'
          : 'bg-slate-950/90 text-emerald-400 border-emerald-500/60 shadow-emerald-500/25'
      }">
        <span class="w-2 h-2 rounded-full ${isEvent ? 'bg-purple-400 animate-pulse' : 'bg-emerald-400 animate-pulse'}"></span>
        <span class="truncate max-w-[120px] font-bold text-white drop-shadow-xs">${truncatedTitle}</span>
      </div>
      <div class="w-1.5 h-1.5 mx-auto -mt-0.5 rotate-45 ${isEvent ? 'bg-purple-500' : 'bg-emerald-500'}"></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-emerald-pin',
    iconSize: [140, 36],
    iconAnchor: [70, 36],
    popupAnchor: [0, -34],
  });
};

const createClusterDivIcon = (count: number): L.DivIcon => {
  const html = `
    <div class="group cursor-pointer select-none">
      <div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-emerald-500 text-slate-950 border border-emerald-300 shadow-xl shadow-emerald-500/30 transition-transform hover:scale-110 active:scale-95">
        <span class="w-2 h-2 rounded-full bg-slate-950 animate-pulse"></span>
        <span class="font-extrabold text-slate-950 whitespace-nowrap">${count} Pins</span>
      </div>
      <div class="w-1.5 h-1.5 mx-auto -mt-0.5 rotate-45 bg-emerald-500"></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-emerald-cluster',
    iconSize: [90, 32],
    iconAnchor: [45, 32],
  });
};

interface MapEffectsControllerProps {
  command: ViewportCommand | null;
  onUserPan: (center: [number, number]) => void;
  onZoomChange: (zoom: number) => void;
}

const MapEffectsController: React.FC<MapEffectsControllerProps> = ({
  command,
  onUserPan,
  onZoomChange,
}) => {
  const map = useMap();
  const suppressNextMoveRef = useRef<boolean>(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    if (!command) return;
    suppressNextMoveRef.current = true;
    if (command.type === 'flyTo') {
      map.flyTo(command.center, command.zoom, { duration: 1.0 });
    } else if (command.type === 'fitBounds' && command.points.length > 0) {
      if (command.points.length === 1) {
        map.flyTo(command.points[0], 12, { duration: 1.0 });
      } else {
        const bounds = L.latLngBounds(command.points);
        map.fitBounds(bounds, { padding: [55, 55], maxZoom: 13 });
      }
    }
  }, [command, map]);

  useMapEvents({
    moveend() {
      const c = map.getCenter();
      if (suppressNextMoveRef.current) {
        suppressNextMoveRef.current = false;
        return;
      }
      onUserPan([Number(c.lat.toFixed(6)), Number(c.lng.toFixed(6))]);
    },
    zoomend() {
      onZoomChange(map.getZoom());
    },
  });

  return null;
};

export const InteractiveMapView: React.FC<InteractiveMapViewProps> = ({
  events = [],
  services = [],
  currentUser,
  onUpdateUser,
  onSelectEvent,
  onSelectService,
  onOpenProfile,
}) => {
  const [apiPins, setApiPins] = useState<MapItem[]>([]);
  const [totalApiPinsCount, setTotalApiPinsCount] = useState<number>(0);

  // Filter & Spatial Radius Query State
  const [filterType, setFilterType] = useState<'all' | 'services' | 'events'>('all');
  const [radiusKm, setRadiusKm] = useState<number>(35);
  const [searchCenter, setSearchCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [viewportCenter, setViewportCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [currentZoom, setCurrentZoom] = useState<number>(DEFAULT_ZOOM);
  const [hasMovedCenter, setHasMovedCenter] = useState<boolean>(false);
  const [isGlobalView, setIsGlobalView] = useState<boolean>(false);
  const [viewportCommand, setViewportCommand] = useState<ViewportCommand | null>(null);

  const [selectedItem, setSelectedItem] = useState<MapItem | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState<boolean>(false);
  const [locatingUser, setLocatingUser] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [pinRefreshTick, setPinRefreshTick] = useState<number>(0);

  const issueCommand = useCallback(
    (cmd: { type: 'flyTo'; center: [number, number]; zoom: number } | { type: 'fitBounds'; points: [number, number][] }) => {
      setViewportCommand({ ...cmd, seq: Date.now() + Math.random() });
    },
    []
  );

  // Fetch total pin count once (or after user updates business location) for "Show All Pins" context
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/map/pins/', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.results)) {
          setTotalApiPinsCount(data.results.length);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [pinRefreshTick, currentUser?.show_on_map, currentUser?.business_latitude, currentUser?.business_longitude]);

  // Fetch pins dynamically from backend GeoDjango / Haversine radius endpoint
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (!isGlobalView) {
      params.set('lat', String(searchCenter[0]));
      params.set('lng', String(searchCenter[1]));
      params.set('radius_km', String(radiusKm));
    }
    if (filterType === 'services') {
      params.set('type', 'all');
    }

    const queryStr = params.toString();
    fetch(`/api/map/pins/${queryStr ? `?${queryStr}` : ''}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch map pins');
        return res.json();
      })
      .then((data) => {
        if (!data || !Array.isArray(data.results)) return;
        const mapped: MapItem[] = data.results
          .filter(
            (p: any) =>
              p.business_latitude !== null &&
              p.business_latitude !== undefined &&
              p.business_longitude !== null &&
              p.business_longitude !== undefined
          )
          .map((p: any) => {
            const isSvc = p.pin_type === 'service';
            const lat = Number(p.latitude ?? p.business_latitude);
            const lng = Number(p.longitude ?? p.business_longitude);
            const svcData: YouthService | undefined = isSvc
              ? services.find((s) => `srv_${s.id}` === p.id || s.id === p.service_id) ||
                (p.service
                  ? {
                      id: p.service.id || p.service_id || p.id,
                      title: p.service.title || p.title,
                      providerId: p.service.provider?.id || '',
                      providerName: p.service.provider?.full_name || p.owner_name || p.username,
                      providerAvatar: p.service.provider?.avatar || p.avatar || DEFAULT_AVATAR,
                      providerLocation: p.service.location_name || p.address || 'South Africa',
                      providerProvince: 'Gauteng',
                      category: p.service.category || p.category || 'web_dev',
                      priceZar: Number(p.service.price || p.price || 500),
                      priceUnit: p.service.price_unit || p.price_unit || 'project',
                      deliveryTime: '2 - 3 Days',
                      rating: Number(p.rating || 5.0),
                      reviewsCount: 1,
                      description: p.service.description || '',
                      deliverables: Array.isArray(p.service.deliverables) ? p.service.deliverables : [],
                      phone: p.service.phone || '',
                      tags: [],
                      verifiedYouth: Boolean(p.service.verified_youth ?? true),
                      locationName: p.address,
                      latitude: lat,
                      longitude: lng,
                      distanceKm: p.distance_km ?? null,
                    }
                  : undefined)
              : undefined;

            return {
              id: String(p.id),
              type: isSvc ? 'service' : 'business',
              title: p.title || p.business_name || 'Verified Workshop',
              businessName: p.business_name || p.title || 'Verified Workshop',
              ownerName: p.owner_name || p.username || 'Artisan',
              username: p.username || undefined,
              avatar: p.avatar || DEFAULT_AVATAR,
              category: String(p.category || 'Artisan & Tech').replace(/_/g, ' ').toUpperCase(),
              rating: Number(p.rating || 5.0),
              lat,
              lng,
              address: p.address || '',
              priceText:
                isSvc && p.price !== undefined
                  ? `R${Number(p.price).toLocaleString()} / ${p.price_unit || 'project'}`
                  : undefined,
              distanceKm:
                p.distance_km !== undefined && p.distance_km !== null
                  ? Number(p.distance_km)
                  : Number(calculateDistanceKm(searchCenter[0], searchCenter[1], lat, lng).toFixed(2)),
              data: svcData || p,
            };
          });
        setApiPins(mapped);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          setApiPins([]);
        }
      });

    return () => controller.abort();
  }, [searchCenter, radiusKm, isGlobalView, filterType, pinRefreshTick, services]);

  // Combine backend radius-filtered pins with current user's public pin, client-created services, and public event venues
  const visiblePinsInRadius = useMemo<MapItem[]>(() => {
    const list: MapItem[] = [];
    const seenIds = new Set<string>();
    const seenServiceTitles = new Set<string>();

    // 1. Current user's live business pin (if show_on_map is enabled)
    if (
      currentUser &&
      currentUser.show_on_map &&
      currentUser.business_latitude !== null &&
      currentUser.business_latitude !== undefined &&
      currentUser.business_longitude !== null &&
      currentUser.business_longitude !== undefined
    ) {
      const lat = Number(currentUser.business_latitude);
      const lng = Number(currentUser.business_longitude);
      const dist = Number(calculateDistanceKm(searchCenter[0], searchCenter[1], lat, lng).toFixed(2));
      if (isGlobalView || dist <= radiusKm) {
        const uid = String(currentUser.id);
        seenIds.add(uid);
        list.push({
          id: uid,
          type: 'business',
          title: currentUser.business_name || `${currentUser.name} Studio`,
          businessName: currentUser.business_name || `${currentUser.name} Studio`,
          ownerName: currentUser.name,
          username: currentUser.username || currentUser.handle?.replace(/^@/, ''),
          avatar: currentUser.avatar || DEFAULT_AVATAR,
          category: (currentUser.skills?.[0] || 'Artisan & Tech').toUpperCase(),
          rating: Number(currentUser.rating || 5.0),
          lat,
          lng,
          address: currentUser.business_address,
          priceText: currentUser.hourlyRate ? String(currentUser.hourlyRate) : undefined,
          distanceKm: dist,
          data: currentUser,
        });
      }
    }

    // 2. Backend-filtered GeoDjango / Haversine pins (/api/map/pins/)
    if (filterType !== 'events') {
      apiPins.forEach((pin) => {
        if (!seenIds.has(pin.id)) {
          seenIds.add(pin.id);
          if (pin.type === 'service') {
            seenServiceTitles.add(pin.title.toLowerCase());
          }
          list.push(pin);
        }
      });

      // Merge locally-created client services that have explicit coordinates and aren't yet in apiPins
      services.forEach((svc) => {
        if (svc.latitude === null || svc.latitude === undefined || svc.longitude === null || svc.longitude === undefined) {
          return;
        }
        if (seenIds.has(`srv_${svc.id}`) || seenServiceTitles.has(svc.title.toLowerCase())) {
          return;
        }
        const dist = Number(
          calculateDistanceKm(searchCenter[0], searchCenter[1], Number(svc.latitude), Number(svc.longitude)).toFixed(2)
        );
        if (!isGlobalView && dist > radiusKm) return;
        seenIds.add(`srv_${svc.id}`);
        list.push({
          id: `srv_${svc.id}`,
          type: 'service',
          title: svc.title,
          businessName: `${svc.providerName}'s Workshop`,
          ownerName: svc.providerName,
          avatar: svc.providerAvatar || DEFAULT_AVATAR,
          category: svc.category.replace(/_/g, ' ').toUpperCase(),
          rating: svc.rating,
          lat: Number(svc.latitude),
          lng: Number(svc.longitude),
          address: svc.locationName || svc.providerLocation,
          priceText: `R${svc.priceZar} / ${svc.priceUnit}`,
          distanceKm: dist,
          data: svc,
        });
      });
    }

    // 3. Public Community Event Venues (always public event hubs)
    if (filterType === 'all' || filterType === 'events') {
      const eventVenues = [
        { lat: -26.1929, lng: 28.0305, loc: 'Tshimologong Tech Zone, Braamfontein' },
        { lat: -26.2361, lng: 27.9152, loc: 'Diepkloof Community Hall, Soweto' },
        { lat: -25.7545, lng: 28.1928, loc: 'Pretoria Arts & Tech Pavilion' },
        { lat: -33.9312, lng: 18.4608, loc: 'Woodstock Exchange, Cape Town' },
      ];

      events.forEach((evt, idx) => {
        const venue = eventVenues[idx % eventVenues.length];
        const dist = Number(calculateDistanceKm(searchCenter[0], searchCenter[1], venue.lat, venue.lng).toFixed(2));
        if (!isGlobalView && dist > radiusKm) return;
        list.push({
          id: `evt_${evt.id}`,
          type: 'event',
          title: evt.title,
          businessName: evt.title,
          ownerName: evt.location,
          avatar: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=200&auto=format&fit=crop&q=80',
          category: 'TECH & ARTISAN SUMMIT',
          rating: 4.9,
          lat: venue.lat,
          lng: venue.lng,
          address: evt.location || venue.loc,
          priceText: evt.dateBadge,
          distanceKm: dist,
          data: evt,
        });
      });
    }

    return list.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  }, [apiPins, services, events, currentUser, filterType, searchCenter, radiusKm, isGlobalView]);

  // Cluster pins automatically when zoomed out far (zoom <= 8)
  const renderItems = useMemo(() => {
    if (currentZoom > 8 || visiblePinsInRadius.length <= 2) {
      return visiblePinsInRadius.map((item) => ({ kind: 'single' as const, item }));
    }

    const clusters: { center: [number, number]; items: MapItem[] }[] = [];
    visiblePinsInRadius.forEach((item) => {
      const existing = clusters.find(
        (c) => calculateDistanceKm(c.center[0], c.center[1], item.lat, item.lng) < 55
      );
      if (existing) {
        existing.items.push(item);
      } else {
        clusters.push({ center: [item.lat, item.lng], items: [item] });
      }
    });

    return clusters.map((cluster) =>
      cluster.items.length > 1
        ? { kind: 'cluster' as const, center: cluster.center, items: cluster.items }
        : { kind: 'single' as const, item: cluster.items[0] }
    );
  }, [visiblePinsInRadius, currentZoom]);

  const handleFitAllPins = async () => {
    setIsGlobalView(true);
    setHasMovedCenter(false);
    try {
      const res = await fetch('/api/map/pins/');
      if (res.ok) {
        const data = await res.json();
        const points: [number, number][] = (data?.results || [])
          .filter((p: any) => p.business_latitude != null && p.business_longitude != null)
          .map((p: any) => [Number(p.latitude ?? p.business_latitude), Number(p.longitude ?? p.business_longitude)]);
        if (points.length > 0) {
          issueCommand({ type: 'fitBounds', points });
          return;
        }
      }
    } catch {
      // fallback below
    }
    if (visiblePinsInRadius.length > 0) {
      issueCommand({
        type: 'fitBounds',
        points: visiblePinsInRadius.map((p) => [p.lat, p.lng]),
      });
    }
  };

  const handleNearMe = () => {
    const fallbackLocation: [number, number] =
      currentUser?.business_latitude && currentUser?.business_longitude
        ? [Number(currentUser.business_latitude), Number(currentUser.business_longitude)]
        : DEFAULT_CENTER;

    const fallbackLabel =
      currentUser?.business_latitude && currentUser?.business_longitude
        ? currentUser.business_name || 'your saved business location'
        : 'Johannesburg, South Africa';

    if (!navigator.geolocation) {
      setIsGlobalView(false);
      setSearchCenter(fallbackLocation);
      setHasMovedCenter(false);
      issueCommand({ type: 'flyTo', center: fallbackLocation, zoom: 12 });
      setLocationError(`Geolocation is unavailable in this browser. Centered on ${fallbackLabel}.`);
      setTimeout(() => setLocationError(null), 5000);
      return;
    }

    setLocatingUser(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        const newCenter: [number, number] = [
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6)),
        ];
        setIsGlobalView(false);
        setSearchCenter(newCenter);
        setViewportCenter(newCenter);
        setHasMovedCenter(false);
        issueCommand({ type: 'flyTo', center: newCenter, zoom: 12 });
      },
      (err) => {
        setLocatingUser(false);
        setIsGlobalView(false);
        setSearchCenter(fallbackLocation);
        setViewportCenter(fallbackLocation);
        setHasMovedCenter(false);
        issueCommand({ type: 'flyTo', center: fallbackLocation, zoom: 12 });

        if (
          err.code === 1 ||
          err.message.toLowerCase().includes('permissions policy') ||
          err.message.toLowerCase().includes('denied')
        ) {
          setLocationError(
            `Location access is blocked in this preview. Centered on ${fallbackLabel}. Open in a browser tab for live GPS.`
          );
        } else {
          setLocationError(`Could not retrieve location (${err.message}). Centered on ${fallbackLabel}.`);
        }
        setTimeout(() => setLocationError(null), 6000);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  const handleSearchThisArea = () => {
    setIsGlobalView(false);
    setSearchCenter(viewportCenter);
    setHasMovedCenter(false);
  };

  const handleRadiusSliderChange = (nextRadius: number) => {
    setIsGlobalView(false);
    setRadiusKm(nextRadius);
  };

  const hasAnyPinsInPlatform = totalApiPinsCount > 0 || visiblePinsInRadius.length > 0 || events.length > 0;
  const shouldShowEmptyState = visiblePinsInRadius.length === 0;

  return (
    <div className="w-full flex flex-col gap-4 pb-8">
      <div className="relative w-full h-[calc(100vh-160px)] min-h-[500px] bg-[#0c0c0e] rounded-3xl overflow-hidden border border-neutral-800 shadow-2xl flex flex-col">
        {/* Top Floating Control Bar */}
        <div className="absolute top-4 left-4 right-4 z-400 flex flex-wrap items-center justify-between gap-3 pointer-events-none">
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto bg-[#18181b]/90 backdrop-blur-md p-2 rounded-2xl border border-neutral-800 shadow-2xl">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setFilterType('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  filterType === 'all'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                }`}
              >
                All Pins ({visiblePinsInRadius.length})
              </button>

              <button
                onClick={() => setFilterType('services')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  filterType === 'services'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Services</span>
              </button>

              <button
                onClick={() => setFilterType('events')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  filterType === 'events'
                    ? 'bg-purple-500 text-slate-950 shadow-md shadow-purple-500/25'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Events</span>
              </button>
            </div>

            <div className="h-5 w-[1px] bg-neutral-800 mx-1 hidden sm:block" />

            <div className="flex items-center gap-2 px-2 py-1 bg-neutral-900/80 rounded-xl border border-neutral-800 text-xs">
              <Sliders className="w-3 h-3 text-emerald-400" />
              <span className="text-neutral-400 text-[11px] font-bold">Radius:</span>
              <input
                type="range"
                min="5"
                max="150"
                step="5"
                value={radiusKm}
                onChange={(e) => handleRadiusSliderChange(Number(e.target.value))}
                className="w-16 sm:w-24 accent-emerald-500 cursor-pointer"
              />
              <span className="text-emerald-400 font-extrabold text-[11px] min-w-[44px]">
                {isGlobalView ? 'All SA' : `${radiusKm}km`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
            {hasAnyPinsInPlatform && (
              <button
                onClick={handleFitAllPins}
                title="Show all pins across South Africa"
                className={`px-3.5 py-2 backdrop-blur-md border rounded-2xl text-xs font-bold shadow-xl flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
                  isGlobalView
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                    : 'bg-[#18181b]/90 hover:bg-neutral-800 text-neutral-200 border-neutral-700/80'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-emerald-400" />
                <span className="hidden sm:inline">
                  Show All Pins{totalApiPinsCount > 0 ? ` (${totalApiPinsCount})` : ''}
                </span>
              </button>
            )}

            <button
              onClick={handleNearMe}
              disabled={locatingUser}
              className="px-3.5 py-2 bg-[#18181b]/90 backdrop-blur-md hover:bg-neutral-800 text-neutral-200 border border-neutral-700/80 rounded-2xl text-xs font-bold shadow-xl flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer"
              title="Center map on your current GPS location"
            >
              <Navigation className={`w-3.5 h-3.5 text-teal-400 ${locatingUser ? 'animate-spin' : ''}`} />
              <span>{locatingUser ? 'Locating...' : 'Near Me'}</span>
            </button>

            {currentUser && (
              <button
                onClick={() => setIsLocationModalOpen(true)}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-2xl text-xs font-black shadow-lg shadow-emerald-500/25 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>{currentUser.show_on_map ? 'Manage Business Pin' : '+ Add Business Pin'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Floating "Search This Area" Prompt on Map Drag */}
        {hasMovedCenter && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-400 animate-in fade-in slide-in-from-top-3 duration-200 flex items-center gap-2 pointer-events-auto">
            <button
              onClick={handleSearchThisArea}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-full shadow-2xl flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Search This Area ({radiusKm}km)</span>
            </button>

            {hasAnyPinsInPlatform && (
              <button
                onClick={handleFitAllPins}
                className="px-4 py-2 bg-[#18181b]/95 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 font-bold text-xs rounded-full shadow-2xl flex items-center gap-1.5 transition cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-emerald-400" />
                <span>Show All Pins</span>
              </button>
            )}
          </div>
        )}

        {/* Geolocation Feedback Banner */}
        {locationError && (
          <div className="absolute top-20 left-1/2 -translate-x-1/2 z-400 max-w-md w-[92%] bg-[#18181b]/95 text-amber-200 border border-amber-500/40 px-4 py-3 rounded-2xl text-xs font-semibold shadow-2xl backdrop-blur-md flex items-start justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-200 pointer-events-auto">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{locationError}</span>
            </div>
            <button
              onClick={() => setLocationError(null)}
              className="text-neutral-400 hover:text-white p-0.5 shrink-0 transition"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Dark OpenStreetMap Tile & Popup Styling */}
        <style>{`
          .leaflet-tile-pane {
            filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%) !important;
          }
          .dark-emerald-popup .leaflet-popup-content-wrapper {
            background: #18181b;
            color: #f4f4f5;
            border: 1px solid #27272a;
            border-radius: 16px;
            box-shadow: 0 20px 35px -10px rgba(0,0,0,0.75);
            padding: 0;
          }
          .dark-emerald-popup .leaflet-popup-content {
            margin: 12px;
            min-width: 215px;
          }
          .dark-emerald-popup .leaflet-popup-tip {
            background: #18181b;
            border: 1px solid #27272a;
          }
          .dark-emerald-popup .leaflet-popup-close-button {
            color: #a1a1aa !important;
            padding: 6px 8px 0 0 !important;
          }
          .dark-emerald-popup .leaflet-popup-close-button:hover {
            color: #ffffff !important;
          }
        `}</style>

        {/* Declarative React-Leaflet Map */}
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          zoomControl={false}
          className="w-full h-full z-0 bg-[#09090b]"
          style={{ minHeight: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <ZoomControl position="bottomright" />

          <MapEffectsController
            command={viewportCommand}
            onUserPan={(center) => {
              setViewportCenter(center);
              setHasMovedCenter(true);
            }}
            onZoomChange={setCurrentZoom}
          />

          {!isGlobalView && (
            <Circle
              center={searchCenter}
              radius={radiusKm * 1000}
              pathOptions={{
                color: '#10b981',
                weight: 1.5,
                opacity: 0.65,
                fillColor: '#10b981',
                fillOpacity: 0.06,
                dashArray: '4, 8',
              }}
            />
          )}

          {renderItems.map((entry, idx) => {
            if (entry.kind === 'cluster') {
              return (
                <Marker
                  key={`cluster_${idx}_${entry.items.length}`}
                  position={entry.center}
                  icon={createClusterDivIcon(entry.items.length)}
                  eventHandlers={{
                    click: () => {
                      issueCommand({
                        type: 'fitBounds',
                        points: entry.items.map((it) => [it.lat, it.lng]),
                      });
                    },
                  }}
                />
              );
            }

            const item = entry.item;
            return (
              <Marker
                key={item.id}
                position={[item.lat, item.lng]}
                icon={createPinDivIcon(item)}
                eventHandlers={{
                  click: () => setSelectedItem(item),
                }}
              >
                <Popup className="dark-emerald-popup">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={item.avatar}
                        alt={item.ownerName}
                        className="w-9 h-9 rounded-xl object-cover border border-emerald-500/60 shrink-0"
                      />
                      <div className="min-w-0">
                        <h4 className="text-[13px] font-extrabold text-white truncate m-0">
                          {item.businessName}
                        </h4>
                        <span className="text-[10px] font-bold text-emerald-400 uppercase block truncate">
                          {item.category}
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-neutral-300 leading-snug m-0 line-clamp-2">
                      {item.title}
                    </p>

                    {item.address && (
                      <div className="flex items-center gap-1 text-[10px] text-neutral-400">
                        <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span className="truncate">{item.address}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-neutral-800 text-[11px]">
                      <span className="font-extrabold text-amber-400">
                        ★ {item.rating.toFixed(1)}
                        {item.distanceKm !== null && item.distanceKm !== undefined && (
                          <span className="text-neutral-400 font-semibold ml-1.5">
                            · {item.distanceKm.toFixed(1)} km
                          </span>
                        )}
                      </span>
                      <span className="text-emerald-400 font-extrabold">
                        {item.priceText || 'Verified'}
                      </span>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>

        {/* Bottom Privacy Notice */}
        <div className="absolute bottom-4 left-4 z-400 bg-[#18181b]/90 backdrop-blur-md border border-neutral-800 text-neutral-300 px-3.5 py-2 rounded-2xl shadow-xl flex items-center gap-2 text-[11px] pointer-events-auto">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Privacy-First Map:</strong> Personal home addresses are strictly hidden. Only designated public business pins appear.
          </span>
        </div>

        {/* Selected Pin Detail Card */}
        {selectedItem && (
          <div className="absolute bottom-4 right-4 z-400 max-w-sm w-full bg-[#18181b]/95 border border-neutral-800 p-4 rounded-3xl shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-4 duration-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={selectedItem.avatar}
                  alt={selectedItem.ownerName}
                  className="w-11 h-11 rounded-2xl object-cover border border-emerald-500/40"
                />
                <div>
                  <span className="text-[10px] font-black uppercase text-emerald-400 tracking-wider block">
                    {selectedItem.category}
                  </span>
                  <h4 className="text-sm font-black text-white leading-tight">
                    {selectedItem.businessName}
                  </h4>
                  <span className="text-xs text-neutral-400 font-medium">
                    {selectedItem.ownerName}
                    {selectedItem.distanceKm !== null && selectedItem.distanceKm !== undefined
                      ? ` · ${selectedItem.distanceKm.toFixed(1)} km away`
                      : ''}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setSelectedItem(null)}
                className="text-neutral-500 hover:text-white p-1"
                aria-label="Close detail card"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-300 mt-2.5 line-clamp-2 leading-relaxed">
              {selectedItem.title}
            </p>

            <div className="flex items-center justify-between pt-3 mt-3 border-t border-neutral-800 text-xs">
              <div className="flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                <span className="font-extrabold text-white">{selectedItem.rating.toFixed(1)}</span>
                {selectedItem.priceText && (
                  <span className="text-emerald-400 font-bold ml-1">({selectedItem.priceText})</span>
                )}
              </div>

              {selectedItem.type === 'service' && onSelectService ? (
                <button
                  onClick={() => onSelectService(selectedItem.data)}
                  className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow transition cursor-pointer"
                >
                  Book / View Service
                </button>
              ) : selectedItem.type === 'event' && onSelectEvent ? (
                <button
                  onClick={() => onSelectEvent(selectedItem.data)}
                  className="px-3.5 py-1.5 bg-purple-500 hover:bg-purple-400 text-slate-950 font-black text-xs rounded-xl shadow transition cursor-pointer"
                >
                  View Event
                </button>
              ) : onOpenProfile ? (
                <button
                  onClick={() => onOpenProfile(selectedItem.ownerName || selectedItem.username || '')}
                  className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow transition cursor-pointer"
                >
                  View Full Profile
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Empty Radius State Card */}
      {shouldShowEmptyState && (
        <div className="w-full max-w-xl mx-auto bg-transparent border border-neutral-800/80 p-5 rounded-3xl text-center space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="w-10 h-10 rounded-2xl bg-white/[0.04] border border-neutral-800 text-emerald-400 flex items-center justify-center mx-auto">
            <Compass className="w-5 h-5" />
          </div>

          <div>
            <h4 className="text-sm font-black text-white">
              {hasAnyPinsInPlatform ? `No pins within ${radiusKm}km of this center` : 'No businesses found'}
            </h4>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              {hasAnyPinsInPlatform
                ? "Expand your radius slider or click 'Show All Pins' to view artisans and services across South Africa."
                : 'Be the first artisan or service provider to add your business to the map!'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {hasAnyPinsInPlatform ? (
              <>
                <button
                  onClick={handleFitAllPins}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/25 transition cursor-pointer flex items-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Show All Pins</span>
                </button>

                <button
                  onClick={() => handleRadiusSliderChange(Math.min(radiusKm + 35, 150))}
                  className="px-3.5 py-2 bg-transparent hover:bg-neutral-800/60 border border-neutral-700/80 text-neutral-200 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Expand to {Math.min(radiusKm + 35, 150)}km
                </button>

                {currentUser && (
                  <button
                    onClick={() => setIsLocationModalOpen(true)}
                    className="px-3.5 py-2 bg-transparent hover:bg-neutral-800/60 border border-neutral-700/80 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Add Your Business
                  </button>
                )}
              </>
            ) : (
              currentUser && (
                <button
                  onClick={() => setIsLocationModalOpen(true)}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-emerald-500/25 transition cursor-pointer"
                >
                  + Add Business Pin
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Modal: Business Location Form */}
      {isLocationModalOpen && currentUser && (
        <div className="fixed inset-0 z-500 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="max-w-xl w-full">
            <BusinessLocationForm
              currentUser={currentUser}
              onUpdateUser={(u) => {
                onUpdateUser?.(u);
                setPinRefreshTick((t) => t + 1);
                if (u.show_on_map && u.business_latitude && u.business_longitude) {
                  const newPos: [number, number] = [Number(u.business_latitude), Number(u.business_longitude)];
                  setIsGlobalView(false);
                  setSearchCenter(newPos);
                  issueCommand({ type: 'flyTo', center: newPos, zoom: 12 });
                }
                setIsLocationModalOpen(false);
              }}
              onClose={() => setIsLocationModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
