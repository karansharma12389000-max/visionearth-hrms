// src/pages/admin/AttendanceEditor.jsx
//
// Vision Earth HRMS — Executive Admin Attendance Editor
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ Filter by Month, Year, Employee (with search + Prev/Next employee quick switcher)
// ✅ Monthly Summary Strip + clickable Status Filter Pills
// ✅ + Add Attendance button (with Date picker, Status, Quick Shift Presets, Time pickers, Map pin, Projects & Timeline sync)
// ✅ Edit any record inline + save to DB (with duplicate-date safeguard on new entries)
// ✅ One-tap "Same as Check-In" location copy + Interactive Map Picker (Leaflet + Nominatim)
// ✅ Full Work Completed / Projects editor (project1..project6 + details)
// ✅ Syncs `attendance` AND `check_in_out` tables so route timelines render identically to device check-ins

import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

// ============================================
// CONSTANTS
// ============================================
const STATUS_OPTIONS = [
  { value: 'P', label: 'Present', color: '#16A34A' },
  { value: 'A', label: 'Absent', color: '#EF4444' },
  { value: 'D', label: 'Delayed', color: '#F59E0B' },
  { value: 'B', label: 'Beyond Delay', color: '#DC2626' },
  { value: 'L', label: 'Leave', color: '#3B82F6' },
  { value: 'F', label: 'Forgot Out', color: '#F97316' },
];

const SHIFT_PRESETS = [
  { label: '09:30 – 18:30', inTime: '09:30', outTime: '18:30', status: 'P' },
  { label: '10:00 – 19:00', inTime: '10:00', outTime: '19:00', status: 'P' },
  { label: 'Half Day (4.5h)', inTime: '09:30', outTime: '14:00', status: 'P' },
];

const statusColor = (s) => {
  const map = {
    P: '#16A34A',
    Present: '#16A34A',
    A: '#EF4444',
    Absent: '#EF4444',
    D: '#F59E0B',
    Delayed: '#F59E0B',
    B: '#DC2626',
    'Beyond Delay': '#DC2626',
    L: '#3B82F6',
    Leave: '#3B82F6',
    F: '#F97316',
    Forgotten: '#F97316',
  };
  return map[s] || '#64748B';
};

const statusShort = (s) => {
  const map = {
    P: 'P',
    Present: 'P',
    A: 'A',
    Absent: 'A',
    D: 'D',
    Delayed: 'D',
    B: 'B',
    'Beyond Delay': 'B',
    L: 'L',
    Leave: 'L',
    F: 'F',
    Forgotten: 'F',
  };
  return map[s] || '?';
};

const getDayName = (dateStr) => {
  if (!dateStr) return '';
  try {
    const d = new Date(`${dateStr}T12:00:00+05:30`);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return '';
  }
};

// ============================================
// TIME & GPS HELPERS
// ============================================
const toTimeInputVal = (val) => {
  if (!val) return '';
  const s = String(val).trim();

  if (s.includes('T')) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const parts = d
        .toLocaleTimeString('en-GB', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
        .split(':');
      if (parts.length >= 2)
        return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
    }
  }

  const ampmMatch = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let h = parseInt(ampmMatch[1], 10);
    const m = ampmMatch[2];
    const mer = ampmMatch[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }

  const h24Match = s.match(/^(\d{1,2}):(\d{2})/);
  if (h24Match) {
    return `${String(parseInt(h24Match[1], 10)).padStart(2, '0')}:${h24Match[2]}`;
  }

  return '';
};

const toDbTimeString = (hhmm) => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  return `${hhmm}:00`;
};

const toISTTimestampISO = (dateStr, hhmm) => {
  if (!dateStr || !hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const d = new Date(`${dateStr}T${hhmm}:00+05:30`);
  return isNaN(d.getTime()) ? null : d.toISOString();
};

const computeHoursBetween = (inHHMM, outHHMM) => {
  if (!inHHMM || !outHHMM) return null;
  const [ih, im] = inHHMM.split(':').map(Number);
  const [oh, om] = outHHMM.split(':').map(Number);
  if ([ih, im, oh, om].some((n) => Number.isNaN(n))) return null;
  const diffMins = oh * 60 + om - (ih * 60 + im);
  if (diffMins <= 0) return null;
  return Math.round((diffMins / 60) * 100) / 100;
};

const parseLatLng = (gpsStr) => {
  if (!gpsStr) return null;
  const parts = String(gpsStr)
    .split(',')
    .map((p) => parseFloat(p.trim()));
  if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { lat: parts[0], lng: parts[1] };
  }
  return null;
};

// ============================================
// LEAFLET LOADER + INTERACTIVE MAP PICKER MODAL
// ============================================
const ensureLeafletLoaded = () => {
  return new Promise((resolve, reject) => {
    if (window.L) {
      resolve(window.L);
      return;
    }

    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById('leaflet-js');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.L));
      existingScript.addEventListener('error', reject);
      return;
    }

    const script = document.createElement('script');
    script.id = 'leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    document.body.appendChild(script);
  });
};

const reverseGeocodeEnglish = async (lat, lng) => {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&accept-language=en&addressdetails=1`,
      { headers: { 'Accept-Language': 'en' } }
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.display_name) return data.display_name.trim();
    }
  } catch (err) {
    console.warn('Reverse geocode error:', err);
  }
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
};

const MapLocationPickerModal = ({
  isOpen,
  title,
  initialGps,
  initialAddress,
  onClose,
  onConfirm,
  cardBg,
  textPrimary,
  textSecondary,
  textMuted,
  border,
  dark,
}) => {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);

  const defaultCoords = parseLatLng(initialGps) || { lat: 19.033, lng: 73.0297 };
  const [coords, setCoords] = useState(defaultCoords);
  const [addressText, setAddressText] = useState(initialAddress || '');
  const [searchQuery, setSearchQuery] = useState(initialAddress || '');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [resolvingAddr, setResolvingAddr] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const updatePinnedLocation = async (lat, lng, moveMap = false) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    setCoords({ lat: roundedLat, lng: roundedLng });

    if (markerRef.current) {
      markerRef.current.setLatLng([roundedLat, roundedLng]);
    }
    if (moveMap && mapInstanceRef.current) {
      mapInstanceRef.current.setView([roundedLat, roundedLng], 17);
    }

    setResolvingAddr(true);
    const addr = await reverseGeocodeEnglish(roundedLat, roundedLng);
    setAddressText(addr);
    setResolvingAddr(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    setSearchQuery(initialAddress || '');
    setAddressText(initialAddress || '');
    setSearchResults([]);

    const init = async () => {
      try {
        const L = await ensureLeafletLoaded();
        if (cancelled || !mapContainerRef.current) return;

        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }

        const start = parseLatLng(initialGps) || { lat: 19.033, lng: 73.0297 };
        setCoords(start);

        const map = L.map(mapContainerRef.current, {
          center: [start.lat, start.lng],
          zoom: parseLatLng(initialGps) ? 17 : 12,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap',
          maxZoom: 19,
        }).addTo(map);

        const pinIcon = L.divIcon({
          className: 've-custom-pin',
          html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#16A34A;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.35);"></div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 28],
        });

        const marker = L.marker([start.lat, start.lng], {
          draggable: true,
          icon: pinIcon,
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          updatePinnedLocation(pos.lat, pos.lng, false);
        });

        map.on('click', (e) => {
          updatePinnedLocation(e.latlng.lat, e.latlng.lng, false);
        });

        mapInstanceRef.current = map;
        markerRef.current = marker;
        setMapReady(true);

        setTimeout(() => {
          map.invalidateSize();
        }, 120);

        if (!initialAddress && parseLatLng(initialGps)) {
          updatePinnedLocation(start.lat, start.lng, false);
        }
      } catch (err) {
        console.error('Leaflet init error:', err);
        toast.error('Could not load map');
      }
    };

    init();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSearchPlace = async (e) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    try {
      setSearching(true);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
          q
        )}&limit=5&accept-language=en`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (!res.ok) throw new Error('Search failed');
      const results = await res.json();
      setSearchResults(results || []);
      if (!results || results.length === 0) {
        toast.error('No matching location found — try a broader area name');
      } else {
        const first = results[0];
        await updatePinnedLocation(parseFloat(first.lat), parseFloat(first.lon), true);
      }
    } catch (err) {
      console.error('Place search error:', err);
      toast.error('Location search failed');
    } finally {
      setSearching(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.72)',
        backdropFilter: 'blur(6px)',
        zIndex: 3000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: cardBg,
          borderRadius: THEME.radiusXl,
          padding: '18px',
          maxWidth: '460px',
          width: '100%',
          maxHeight: '92vh',
          overflowY: 'auto',
          border: `1px solid ${border}`,
          boxShadow: '0 24px 64px rgba(2, 6, 23, 0.55)',
          fontFamily: THEME.font,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: textPrimary }}>
              📍 {title}
            </div>
            <div style={{ fontSize: '10px', color: textMuted, fontWeight: 600 }}>
              Search approximate place, then tap or drag pin for exact spot
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              fontSize: '20px',
              color: textMuted,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            ✕
          </button>
        </div>

        {/* Search Box */}
        <form
          onSubmit={handleSearchPlace}
          style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}
        >
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type approximate area, landmark, city..."
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: dark ? '#0F172A' : '#F8FAFC',
              color: textPrimary,
              fontSize: '12px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
            }}
          />
          <button
            type="submit"
            disabled={searching}
            style={{
              padding: '10px 14px',
              borderRadius: THEME.radiusMd,
              border: 'none',
              background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontSize: '12px',
              fontWeight: 800,
              cursor: searching ? 'wait' : 'pointer',
              fontFamily: THEME.font,
              whiteSpace: 'nowrap',
            }}
          >
            {searching ? '⏳' : '🔍 Find'}
          </button>
        </form>

        {/* Search Suggestions */}
        {searchResults.length > 0 && (
          <div
            style={{
              maxHeight: '110px',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              borderRadius: THEME.radiusMd,
              marginBottom: '10px',
              background: dark ? '#0F172A' : '#F8FAFC',
            }}
          >
            {searchResults.map((item, idx) => (
              <div
                key={idx}
                onClick={() => {
                  updatePinnedLocation(parseFloat(item.lat), parseFloat(item.lon), true);
                  setSearchResults([]);
                }}
                style={{
                  padding: '8px 10px',
                  fontSize: '11px',
                  color: textPrimary,
                  borderBottom: idx < searchResults.length - 1 ? `1px solid ${border}` : 'none',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                📌 {item.display_name}
              </div>
            ))}
          </div>
        )}

        {/* Interactive Map Container */}
        <div
          style={{
            width: '100%',
            height: '250px',
            borderRadius: THEME.radiusMd,
            overflow: 'hidden',
            border: `1px solid ${border}`,
            marginBottom: '10px',
            position: 'relative',
            background: dark ? '#0F172A' : '#E2E8F0',
          }}
        >
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
          {!mapReady && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                color: textMuted,
                fontWeight: 700,
              }}
            >
              Loading map...
            </div>
          )}
        </div>

        {/* Selected Address & Coordinates Preview */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: THEME.radiusMd,
            background: dark ? '#0F172A' : '#F0FDF4',
            border: '1px solid rgba(22, 163, 74, 0.35)',
            marginBottom: '12px',
          }}
        >
          <div
            style={{
              fontSize: '10px',
              fontWeight: 800,
              color: '#16A34A',
              textTransform: 'uppercase',
              marginBottom: '4px',
            }}
          >
            {resolvingAddr ? '⏳ Fetching exact English address...' : '✅ Pinned English Address'}
          </div>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: textPrimary,
              lineHeight: 1.4,
            }}
          >
            {addressText || 'Tap on map to select location'}
          </div>
          <div
            style={{
              fontSize: '10px',
              color: textMuted,
              marginTop: '4px',
              fontWeight: 700,
            }}
          >
            🌐 GPS: {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
          </div>
        </div>

        {/* Confirm / Cancel */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              padding: '11px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: 'transparent',
              color: textSecondary,
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              fontFamily: THEME.font,
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resolvingAddr || !addressText}
            onClick={() =>
              onConfirm({
                address: addressText,
                gps: `${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`,
              })
            }
            style={{
              flex: 1,
              padding: '11px',
              borderRadius: THEME.radiusMd,
              border: 'none',
              background:
                resolvingAddr || !addressText
                  ? '#64748B'
                  : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '13px',
              cursor: resolvingAddr || !addressText ? 'not-allowed' : 'pointer',
              fontFamily: THEME.font,
            }}
          >
            Use This Location
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================
// MAIN ADMIN ATTENDANCE EDITOR
// ============================================
export const AdminAttendanceEditor = () => {
  const { theme, toggleDark } = useTheme();
  const { isAdmin } = useAuth();
  const dark = isDark(theme);

  const _istNow = new Date();
  const _istMonth = parseInt(
    _istNow.toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      month: '2-digit',
    })
  );
  const _istYear = parseInt(
    _istNow.toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
    })
  );

  // ============================================
  // STATE
  // ============================================
  const [month, setMonth] = useState(_istMonth);
  const [year, setYear] = useState(_istYear);

  const [employees, setEmployees] = useState([]);
  const [empSearch, setEmpSearch] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [showEmpDropdown, setShowEmpDropdown] = useState(false);

  const [records, setRecords] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);

  const [editingRecord, setEditingRecord] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [mapPickerTarget, setMapPickerTarget] = useState(null);

  const dropdownRef = useRef(null);

  // ============================================
  // HARMONIZED SLATE/NAVY & BOTANICAL THEME
  // ============================================
  const pageBg = dark ? '#0F172A' : '#F3F6F5';
  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F8FAFC';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const cardShadow = dark
    ? '0 8px 24px rgba(2, 6, 23, 0.45)'
    : '0 4px 20px rgba(15, 23, 42, 0.04)';

  // ============================================
  // FETCH EMPLOYEES
  // ============================================
  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('employees')
          .select('id, name, employee_id, department, company, reporting_location')
          .order('name');
        if (error) throw error;
        setEmployees(data || []);
      } catch (err) {
        console.error('Fetch employees failed:', err);
        toast.error('Failed to load employees');
      }
    })();
  }, [isAdmin]);

  // ============================================
  // CLOSE EMPLOYEE DROPDOWN ON OUTSIDE CLICK
  // ============================================
  useEffect(() => {
    const onClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowEmpDropdown(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  // ============================================
  // FETCH ATTENDANCE RECORDS
  // ============================================
  const fetchRecords = async () => {
    if (!selectedEmployee?.id) {
      setRecords([]);
      return;
    }

    try {
      setLoading(true);
      const mm = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      const startDate = `${year}-${mm}-01`;
      const endDate = `${year}-${mm}-${dd}`;

      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', selectedEmployee.id)
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate)
        .order('attendance_date', { ascending: true });

      if (error) throw error;
      setRecords(data || []);
    } catch (err) {
      console.error('Fetch attendance failed:', err);
      toast.error('Failed to load attendance records');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setStatusFilter('ALL');
    fetchRecords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEmployee?.id, month, year]);

  // ============================================
  // FILTERED EMPLOYEE LIST & PREV/NEXT STEPPER
  // ============================================
  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees.slice(0, 50);
    return employees
      .filter((e) => {
        const name = (e.name || '').toLowerCase();
        const empId = (e.employee_id || '').toLowerCase();
        const dept = (e.department || '').toLowerCase();
        return name.includes(q) || empId.includes(q) || dept.includes(q);
      })
      .slice(0, 50);
  }, [employees, empSearch]);

  const currentEmpIndex = useMemo(() => {
    if (!selectedEmployee?.id) return -1;
    return employees.findIndex((e) => e.id === selectedEmployee.id);
  }, [employees, selectedEmployee?.id]);

  const handleStepEmployee = (delta) => {
    if (employees.length === 0) return;
    if (currentEmpIndex === -1) {
      setSelectedEmployee(employees[0]);
      return;
    }
    const nextIdx = (currentEmpIndex + delta + employees.length) % employees.length;
    setSelectedEmployee(employees[nextIdx]);
  };

  // ============================================
  // MONTHLY STATUS SUMMARY & FILTERED RECORDS
  // ============================================
  const statusSummary = useMemo(() => {
    const counts = { P: 0, D: 0, B: 0, A: 0, L: 0, F: 0 };
    records.forEach((r) => {
      const code = statusShort(r.status);
      if (counts[code] !== undefined) counts[code] += 1;
    });
    return counts;
  }, [records]);

  const visibleRecords = useMemo(() => {
    if (statusFilter === 'ALL') return records;
    return records.filter((r) => statusShort(r.status) === statusFilter);
  }, [records, statusFilter]);

  // ============================================
  // OPEN ADD NEW ATTENDANCE MODAL
  // ============================================
  const openAdd = () => {
    if (!selectedEmployee?.id) {
      toast.error('Please select an employee first');
      return;
    }

    const mm = String(month).padStart(2, '0');
    const todayIST = new Date().toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });
    const defaultDate = todayIST.startsWith(`${year}-${mm}-`)
      ? todayIST
      : `${year}-${mm}-01`;

    setEditingRecord({
      _isNew: true,
      _cioId: null,
      employee_id: selectedEmployee.id,
      attendance_date: defaultDate,
      status: 'P',
      check_in_time: '09:30',
      check_out_time: '18:30',
      working_hours: 9,
      check_in_location: '',
      check_out_location: '',
      check_in_gps: '',
      check_out_gps: '',
      reporting_location: selectedEmployee.reporting_location || 'Head Office',
      remarks: '',
      _projects: [{ name: '', details: '' }],
    });
  };

  // ============================================
  // EDIT HANDLERS
  // ============================================
  const openEdit = async (record) => {
    let cioRow = null;
    try {
      if (record.employee_id && record.attendance_date) {
        const dayStart = new Date(`${record.attendance_date}T00:00:00+05:30`).toISOString();
        const dayEnd = new Date(`${record.attendance_date}T23:59:59.999+05:30`).toISOString();
        const { data } = await supabase
          .from('check_in_out')
          .select('*')
          .eq('employee_id', record.employee_id)
          .gte('check_in_time', dayStart)
          .lte('check_in_time', dayEnd)
          .order('check_in_time', { ascending: false })
          .limit(1);
        cioRow = data?.[0] || null;
      }
    } catch {
      /* ignore */
    }

    const inTime =
      toTimeInputVal(record.check_in_time) || toTimeInputVal(cioRow?.check_in_time);
    const outTime =
      toTimeInputVal(record.check_out_time) || toTimeInputVal(cioRow?.check_out_time);

    const projectsList = [];
    for (let i = 1; i <= 6; i++) {
      const name = record[`project${i}`] || (i === 1 ? record.project || '' : '');
      const details = record[`project${i}_details`] || '';
      if (name || details || i === 1) {
        projectsList.push({ name, details });
      }
    }

    setEditingRecord({
      ...record,
      _isNew: false,
      _cioId: cioRow?.id || null,
      check_in_time: inTime,
      check_out_time: outTime,
      check_in_location:
        record.check_in_location ||
        record.check_in_address ||
        cioRow?.check_in_address ||
        '',
      check_out_location:
        record.check_out_location ||
        record.check_out_address ||
        cioRow?.check_out_address ||
        '',
      check_in_gps: record.check_in_gps || cioRow?.check_in_gps || '',
      check_out_gps: record.check_out_gps || cioRow?.check_out_gps || '',
      _projects: projectsList,
    });
  };

  const closeEdit = () => {
    setEditingRecord(null);
    setMapPickerTarget(null);
  };

  const updateEditField = (key, value) => {
    setEditingRecord((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'check_in_time' || key === 'check_out_time') {
        const calc = computeHoursBetween(next.check_in_time, next.check_out_time);
        if (calc !== null) {
          next.working_hours = calc;
        }
      }
      return next;
    });
  };

  const applyShiftPreset = (preset) => {
    const hours = computeHoursBetween(preset.inTime, preset.outTime);
    setEditingRecord((prev) => ({
      ...prev,
      status: preset.status,
      check_in_time: preset.inTime,
      check_out_time: preset.outTime,
      working_hours: hours ?? prev.working_hours,
    }));
  };

  const copyCheckInToCheckOut = () => {
    setEditingRecord((prev) => {
      if (!prev?.check_in_location && !prev?.check_in_gps) {
        toast.error('Pin Check-In location first');
        return prev;
      }
      toast.success('Copied Check-In location to Check-Out');
      return {
        ...prev,
        check_out_location: prev.check_in_location,
        check_out_gps: prev.check_in_gps,
      };
    });
  };

  const updateProjectItem = (idx, field, value) => {
    setEditingRecord((prev) => {
      const list = [...(prev._projects || [])];
      list[idx] = { ...list[idx], [field]: value };
      return { ...prev, _projects: list };
    });
  };

  const addProjectSlot = () => {
    setEditingRecord((prev) => {
      const list = [...(prev._projects || [])];
      if (list.length >= 6) return prev;
      list.push({ name: '', details: '' });
      return { ...prev, _projects: list };
    });
  };

  const removeProjectSlot = (idx) => {
    setEditingRecord((prev) => {
      const list = [...(prev._projects || [])];
      list.splice(idx, 1);
      if (list.length === 0) list.push({ name: '', details: '' });
      return { ...prev, _projects: list };
    });
  };

  // ============================================
  // SAVE ADD OR EDIT (Syncs `attendance` + `check_in_out` for Timeline)
  // ============================================
  const handleSaveEdit = async () => {
    if (!editingRecord) return;

    if (!editingRecord.attendance_date) {
      toast.error('Please select an attendance date');
      return;
    }

    if (!editingRecord.status) {
      toast.error('Please select a status');
      return;
    }

    const cleanProjects = (editingRecord._projects || []).filter(
      (p) => (p.name || '').trim() || (p.details || '').trim()
    );

    const parsedHours =
      editingRecord.working_hours === '' ||
      editingRecord.working_hours === null ||
      editingRecord.working_hours === undefined
        ? null
        : parseFloat(editingRecord.working_hours);

    const dbCheckInTime = toDbTimeString(editingRecord.check_in_time);
    const dbCheckOutTime = toDbTimeString(editingRecord.check_out_time);

    try {
      setSaving(true);

      const projectColumns = {};
      for (let i = 1; i <= 6; i++) {
        const item = cleanProjects[i - 1];
        projectColumns[`project${i}`] = item?.name?.trim() || null;
        projectColumns[`project${i}_details`] = item?.details?.trim() || null;
      }

      const attendancePayload = {
        status: editingRecord.status || null,
        working_hours: Number.isFinite(parsedHours) ? parsedHours : null,
        check_in_time: dbCheckInTime,
        check_out_time: dbCheckOutTime,
        check_in_location: (editingRecord.check_in_location || '').trim() || null,
        check_out_location: (editingRecord.check_out_location || '').trim() || null,
        check_in_gps: (editingRecord.check_in_gps || '').trim() || null,
        check_out_gps: (editingRecord.check_out_gps || '').trim() || null,
        reporting_location: (editingRecord.reporting_location || '').trim() || null,
        project: cleanProjects[0]?.name?.trim() || null,
        ...projectColumns,
        remarks: (editingRecord.remarks || '').trim() || null,
      };

      if (editingRecord._isNew) {
        const { data: existingAtt, error: checkErr } = await supabase
          .from('attendance')
          .select('id')
          .eq('employee_id', editingRecord.employee_id)
          .eq('attendance_date', editingRecord.attendance_date)
          .limit(1);

        if (checkErr) throw checkErr;

        if (existingAtt && existingAtt.length > 0) {
          toast.error(
            `Attendance already exists for ${editingRecord.attendance_date}. Edit that record instead.`
          );
          setSaving(false);
          return;
        }

        const { error: insertErr } = await supabase.from('attendance').insert({
          employee_id: editingRecord.employee_id,
          attendance_date: editingRecord.attendance_date,
          ...attendancePayload,
        });

        if (insertErr) throw insertErr;
      } else {
        const { error: updateErr } = await supabase
          .from('attendance')
          .update(attendancePayload)
          .eq('id', editingRecord.id);

        if (updateErr) throw updateErr;
      }

      const isoCheckIn = toISTTimestampISO(
        editingRecord.attendance_date,
        editingRecord.check_in_time
      );
      const isoCheckOut = toISTTimestampISO(
        editingRecord.attendance_date,
        editingRecord.check_out_time
      );

      if (isoCheckIn && editingRecord.employee_id) {
        const cioPayload = {
          employee_id: editingRecord.employee_id,
          check_in_time: isoCheckIn,
          check_out_time: isoCheckOut,
          check_in_address: (editingRecord.check_in_location || '').trim() || null,
          check_out_address: (editingRecord.check_out_location || '').trim() || null,
          check_in_gps: (editingRecord.check_in_gps || '').trim() || null,
          check_out_gps: (editingRecord.check_out_gps || '').trim() || null,
          working_hours: Number.isFinite(parsedHours) ? parsedHours : null,
          status: isoCheckOut ? 'Checked Out' : 'Checked In',
        };

        if (editingRecord._cioId) {
          const { error: cioErr } = await supabase
            .from('check_in_out')
            .update(cioPayload)
            .eq('id', editingRecord._cioId);
          if (cioErr) console.warn('check_in_out update warning:', cioErr.message);
        } else {
          const dayStart = new Date(
            `${editingRecord.attendance_date}T00:00:00+05:30`
          ).toISOString();
          const dayEnd = new Date(
            `${editingRecord.attendance_date}T23:59:59.999+05:30`
          ).toISOString();

          const { data: existingCio } = await supabase
            .from('check_in_out')
            .select('id')
            .eq('employee_id', editingRecord.employee_id)
            .gte('check_in_time', dayStart)
            .lte('check_in_time', dayEnd)
            .limit(1);

          if (existingCio && existingCio.length > 0) {
            await supabase
              .from('check_in_out')
              .update(cioPayload)
              .eq('id', existingCio[0].id);
          } else {
            await supabase.from('check_in_out').insert(cioPayload);
          }
        }
      }

      toast.success(
        editingRecord._isNew
          ? 'Attendance & route timeline added!'
          : 'Record & route timeline updated!'
      );
      setEditingRecord(null);
      await fetchRecords();
    } catch (err) {
      console.error('Save failed:', err);
      toast.error(err.message || 'Failed to save record');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record) => {
    if (!record) return;
    if (
      !window.confirm(
        `Delete attendance record for ${record.attendance_date}? This cannot be undone.`
      )
    )
      return;
    try {
      setDeletingId(record.id);
      const { error } = await supabase
        .from('attendance')
        .delete()
        .eq('id', record.id);
      if (error) throw error;

      toast.success('Record deleted');
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
    } catch (err) {
      console.error('Delete failed:', err);
      toast.error(err.message || 'Failed to delete record');
    } finally {
      setDeletingId(null);
    }
  };

  // ============================================
  // NOT ADMIN GUARD
  // ============================================
  if (!isAdmin) {
    return (
      <div
        style={{
          maxWidth: '480px',
          margin: '0 auto',
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pageBg,
          padding: '20px',
        }}
      >
        <div
          style={{
            textAlign: 'center',
            padding: '40px 24px',
            background: cardBg,
            borderRadius: THEME.radiusXl,
            border: `1px solid ${border}`,
            width: '100%',
          }}
        >
          <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>
            🔒
          </span>
          <h2
            style={{
              color: textPrimary,
              marginBottom: '8px',
              fontSize: '18px',
              fontWeight: 800,
            }}
          >
            Access Denied
          </h2>
          <p style={{ color: textSecondary, fontSize: '13px' }}>
            Only admins can access the Attendance Editor.
          </p>
        </div>
      </div>
    );
  }

  // ============================================
  // RENDER
  // ============================================
  return (
    <div
      style={{
        maxWidth: '480px',
        margin: '0 auto',
        minHeight: '100vh',
        backgroundColor: pageBg,
        paddingBottom: '120px',
        fontFamily: THEME.font,
      }}
    >
      {/* ============================================
          VEC LOGO-HARMONIZED BOTANICAL IVORY & FOREST HERO HEADER
         ============================================ */}
      <div style={{ padding: '14px 16px 14px' }}>
        <div
          style={{
            background: dark
              ? 'linear-gradient(145deg, #1E293B 0%, #143326 65%, #1A4231 100%)'
              : 'linear-gradient(145deg, #FFFFFF 0%, #F4FBF6 55%, #E6F7EC 100%)',
            borderRadius: '26px',
            padding: '20px 20px 18px',
            boxShadow: dark
              ? '0 16px 36px rgba(2, 6, 23, 0.55)'
              : '0 14px 32px rgba(22, 101, 52, 0.11)',
            border: dark
              ? '1px solid rgba(134, 239, 172, 0.22)'
              : '1.5px solid #BBF7D0',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Top Lime-to-Forest Signature Accent Bar */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background:
                'linear-gradient(90deg, #65A30D 0%, #22C55E 50%, #15803D 100%)',
              pointerEvents: 'none',
            }}
          />

          {/* Subtle Leaf-Green Corner Glow */}
          <div
            style={{
              position: 'absolute',
              top: -55,
              right: -45,
              width: '175px',
              height: '175px',
              borderRadius: '50%',
              background: dark
                ? 'radial-gradient(circle, rgba(74, 222, 128, 0.14) 0%, transparent 70%)'
                : 'radial-gradient(circle, rgba(34, 197, 94, 0.15) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />

          {/* Top Brand Row */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '15px',
                  background: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: dark
                    ? '0 4px 14px rgba(0, 0, 0, 0.35)'
                    : '0 6px 16px rgba(22, 101, 52, 0.12)',
                  border: dark
                    ? '1px solid rgba(134, 239, 172, 0.3)'
                    : '1.5px solid #DCFCE7',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src="/vision-earth-logo.png"
                  alt="Vision Earth"
                  style={{ width: '90%', height: '90%', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 900,
                    color: dark ? '#F8FAFC' : '#14532D',
                    letterSpacing: '0.5px',
                    lineHeight: 1.15,
                  }}
                >
                  ATTENDANCE EDITOR
                </div>
                <div
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    color: dark ? '#4ADE80' : '#16A34A',
                    letterSpacing: '2.3px',
                    marginTop: '3px',
                  }}
                >
                  ADMIN CONTROL TOOL
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                border: `1px solid ${
                  dark ? 'rgba(148, 163, 184, 0.25)' : '#FDE68A'
                }`,
                background: dark
                  ? 'rgba(255, 255, 255, 0.08)'
                  : 'linear-gradient(135deg, #FEF9C3, #FEF08A)',
                fontSize: '15px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {dark ? '☀️' : '🌙'}
            </button>
          </div>

          {/* Bottom Subtitle Strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '8px 12px',
              background: dark
                ? 'rgba(15, 23, 42, 0.45)'
                : 'rgba(220, 252, 231, 0.65)',
              borderRadius: '12px',
              border: dark
                ? '1px solid rgba(74, 222, 128, 0.18)'
                : '1px solid #BBF7D0',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <span
              style={{
                fontSize: '11px',
                color: dark ? '#BBF7D0' : '#14532D',
                fontWeight: 600,
              }}
            >
              ✏️ Add, edit shifts, GPS pins & route timelines
            </span>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: dark ? '#4ADE80' : '#15803D',
                background: dark ? 'rgba(15, 23, 42, 0.55)' : '#FFFFFF',
                padding: '3px 9px',
                borderRadius: '999px',
                border: dark
                  ? '1px solid rgba(74, 222, 128, 0.25)'
                  : '1px solid #BBF7D0',
                whiteSpace: 'nowrap',
              }}
            >
              {getMonthName(month).slice(0, 3)} {year}
            </span>
          </div>
        </div>
      </div>

      {/* FILTERS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            marginBottom: '8px',
          }}
        >
          <select
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value, 10))}
            style={selectStyle({ cardBg, textPrimary, border })}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {getMonthName(m)}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value, 10))}
            style={selectStyle({ cardBg, textPrimary, border })}
          >
            {Array.from({ length: 5 }, (_, i) => _istYear - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Employee search dropdown + Prev/Next quick stepper */}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'stretch' }}>
          <div ref={dropdownRef} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
            <div
              onClick={() => setShowEmpDropdown((v) => !v)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: cardBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: 1,
                }}
              >
                {selectedEmployee
                  ? `${selectedEmployee.name} (${selectedEmployee.employee_id})`
                  : '👤 Select employee…'}
              </span>
              <span style={{ color: textMuted, fontSize: '12px' }}>
                {showEmpDropdown ? '▲' : '▼'}
              </span>
            </div>

            {showEmpDropdown && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  right: 0,
                  background: cardBg,
                  border: `1px solid ${border}`,
                  borderRadius: THEME.radiusMd,
                  boxShadow: '0 12px 32px rgba(0,0,0,0.28)',
                  zIndex: 50,
                  maxHeight: '320px',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                }}
              >
                <div style={{ padding: '8px', borderBottom: `1px solid ${border}` }}>
                  <input
                    autoFocus
                    type="text"
                    placeholder="🔍 Search name, ID, department…"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: `1px solid ${border}`,
                      background: surfaceBg,
                      color: textPrimary,
                      fontSize: '12px',
                      fontWeight: 600,
                      outline: 'none',
                      fontFamily: THEME.font,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div style={{ overflowY: 'auto', flex: 1 }}>
                  {filteredEmployees.length === 0 ? (
                    <div
                      style={{
                        padding: '20px',
                        textAlign: 'center',
                        color: textMuted,
                        fontSize: '12px',
                      }}
                    >
                      No employees found
                    </div>
                  ) : (
                    filteredEmployees.map((emp) => {
                      const isSel = selectedEmployee?.id === emp.id;
                      return (
                        <div
                          key={emp.id}
                          onClick={() => {
                            setSelectedEmployee(emp);
                            setShowEmpDropdown(false);
                            setEmpSearch('');
                          }}
                          style={{
                            padding: '11px 14px',
                            cursor: 'pointer',
                            borderBottom: `1px solid ${border}`,
                            background: isSel
                              ? 'rgba(22, 163, 74, 0.14)'
                              : 'transparent',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                          }}
                          onMouseEnter={(e) => {
                            if (!isSel)
                              e.currentTarget.style.background = dark
                                ? 'rgba(255,255,255,0.04)'
                                : '#F8FAFC';
                          }}
                          onMouseLeave={(e) => {
                            if (!isSel)
                              e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          <div
                            style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #16A34A, #15803D)',
                              color: '#FFFFFF',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '13px',
                              flexShrink: 0,
                            }}
                          >
                            {emp.name?.charAt(0).toUpperCase() || '?'}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '12px',
                                fontWeight: 800,
                                color: textPrimary,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {emp.name}
                            </div>
                            <div
                              style={{
                                fontSize: '10px',
                                color: textMuted,
                                fontWeight: 500,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {emp.employee_id}
                              {emp.department ? ` · ${emp.department}` : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {employees.length > 1 && (
            <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => handleStepEmployee(-1)}
                title="Previous Employee"
                aria-label="Previous Employee"
                style={{
                  width: '38px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: cardBg,
                  color: textPrimary,
                  fontSize: '15px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => handleStepEmployee(1)}
                title="Next Employee"
                aria-label="Next Employee"
                style={{
                  width: '38px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: cardBg,
                  color: textPrimary,
                  fontSize: '15px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                ›
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MONTHLY SUMMARY + CLICKABLE STATUS FILTER PILLS */}
      {selectedEmployee && !loading && records.length > 0 && (
        <div style={{ padding: '0 16px 12px' }}>
          <div
            style={{
              display: 'flex',
              gap: '6px',
              overflowX: 'auto',
              paddingBottom: '4px',
            }}
          >
            {[
              { code: 'ALL', label: `All (${records.length})`, color: '#16A34A' },
              { code: 'P', label: `P: ${statusSummary.P}`, color: '#16A34A' },
              { code: 'D', label: `D: ${statusSummary.D}`, color: '#F59E0B' },
              { code: 'B', label: `B: ${statusSummary.B}`, color: '#DC2626' },
              { code: 'A', label: `A: ${statusSummary.A}`, color: '#EF4444' },
              { code: 'L', label: `L: ${statusSummary.L}`, color: '#3B82F6' },
              { code: 'F', label: `F: ${statusSummary.F}`, color: '#F97316' },
            ]
              .filter((pill) => pill.code === 'ALL' || statusSummary[pill.code] > 0)
              .map((pill) => {
                const active = statusFilter === pill.code;
                return (
                  <button
                    key={pill.code}
                    type="button"
                    onClick={() => setStatusFilter(pill.code)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: '999px',
                      border: `1px solid ${active ? pill.color : border}`,
                      background: active ? pill.color : cardBg,
                      color: active ? '#FFFFFF' : textSecondary,
                      fontSize: '10.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    {pill.label}
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* RECORDS LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '10px',
            gap: '8px',
          }}
        >
          <div
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: textSecondary,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            📋 Records ({visibleRecords.length})
          </div>
          {selectedEmployee && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={openAdd}
                style={{
                  padding: '6px 12px',
                  borderRadius: THEME.radiusPill,
                  border: 'none',
                  background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  boxShadow: '0 4px 12px rgba(22, 163, 74, 0.28)',
                  letterSpacing: '0.2px',
                }}
              >
                + Add Attendance
              </button>
              <button
                type="button"
                onClick={fetchRecords}
                disabled={loading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#16A34A',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                  opacity: loading ? 0.5 : 1,
                }}
              >
                {loading ? '⏳' : '🔄'}
              </button>
            </div>
          )}
        </div>

        {!selectedEmployee ? (
          <EmptyCard
            icon="👆"
            title="Select an employee"
            subtitle="Pick from the dropdown above to view or add attendance"
            cardBg={cardBg}
            border={border}
            textSecondary={textSecondary}
          />
        ) : loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                border: `3px solid ${border}`,
                borderTopColor: '#16A34A',
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto',
              }}
            />
          </div>
        ) : visibleRecords.length === 0 ? (
          <EmptyCard
            icon="📭"
            title="No records found"
            subtitle={
              statusFilter !== 'ALL'
                ? 'No records match the selected status filter'
                : `No attendance for ${getMonthName(month)} ${year} — tap "+ Add Attendance" above`
            }
            cardBg={cardBg}
            border={border}
            textSecondary={textSecondary}
          />
        ) : (
          visibleRecords.map((rec) => (
            <RecordCard
              key={rec.id}
              rec={rec}
              cardBg={cardBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
              cardShadow={cardShadow}
              onEdit={() => openEdit(rec)}
              onDelete={() => handleDelete(rec)}
              deleting={deletingId === rec.id}
            />
          ))
        )}
      </div>

      {/* ADD / EDIT MODAL */}
      {editingRecord && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 2000,
          }}
          onClick={closeEdit}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '440px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '20px',
              }}
            >
              <h3
                style={{
                  fontSize: '16px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                {editingRecord._isNew ? '➕ Add Attendance' : '✏️ Edit Record'}
              </h3>
              <button
                type="button"
                onClick={closeEdit}
                style={{
                  fontSize: '22px',
                  color: textMuted,
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                padding: '10px 14px',
                background: surfaceBg,
                borderRadius: '10px',
                marginBottom: '14px',
                border: `1px solid ${border}`,
                fontSize: '12px',
                fontWeight: 700,
                color: textSecondary,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>
                {selectedEmployee?.name} ({selectedEmployee?.employee_id})
              </span>
              {!editingRecord._isNew && (
                <span>{editingRecord.attendance_date}</span>
              )}
            </div>

            {/* QUICK SHIFT PRESETS */}
            <div style={{ marginBottom: '12px' }}>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '6px',
                }}
              >
                ⚡ Quick Shift Presets
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {SHIFT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyShiftPreset(preset)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(22, 163, 74, 0.35)',
                      background: dark ? 'rgba(22, 163, 74, 0.14)' : '#F0FDF4',
                      color: dark ? '#4ADE80' : '#15803D',
                      fontSize: '10.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* ATTENDANCE DATE (Editable when adding new record) */}
            {editingRecord._isNew && (
              <>
                <FieldLabel text="Attendance Date *" textMuted={textMuted} />
                <input
                  type="date"
                  value={editingRecord.attendance_date || ''}
                  onChange={(e) =>
                    updateEditField('attendance_date', e.target.value)
                  }
                  style={{
                    ...inputStyle({ cardBg, textPrimary, border }),
                    colorScheme: dark ? 'dark' : 'light',
                  }}
                />
              </>
            )}

            {/* STATUS */}
            <FieldLabel text="Status *" textMuted={textMuted} />
            <select
              value={editingRecord.status || ''}
              onChange={(e) => updateEditField('status', e.target.value)}
              style={selectStyle({ cardBg, textPrimary, border })}
            >
              <option value="">— Select —</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label} ({s.value})
                </option>
              ))}
            </select>

            {/* NATIVE TIME SELECTORS (Check-In & Check-Out) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
              }}
            >
              <div>
                <FieldLabel text="Check-In Time" textMuted={textMuted} />
                <input
                  type="time"
                  value={editingRecord.check_in_time || ''}
                  onChange={(e) => updateEditField('check_in_time', e.target.value)}
                  style={{
                    ...inputStyle({ cardBg, textPrimary, border }),
                    colorScheme: dark ? 'dark' : 'light',
                  }}
                />
              </div>

              <div>
                <FieldLabel text="Check-Out Time" textMuted={textMuted} />
                <input
                  type="time"
                  value={editingRecord.check_out_time || ''}
                  onChange={(e) => updateEditField('check_out_time', e.target.value)}
                  style={{
                    ...inputStyle({ cardBg, textPrimary, border }),
                    colorScheme: dark ? 'dark' : 'light',
                  }}
                />
              </div>
            </div>

            {/* WORKING HOURS */}
            <FieldLabel text="Working Hours (Auto-calculated)" textMuted={textMuted} />
            <input
              type="number"
              step="0.01"
              value={editingRecord.working_hours ?? ''}
              onChange={(e) => updateEditField('working_hours', e.target.value)}
              placeholder="e.g. 8.5"
              style={inputStyle({ cardBg, textPrimary, border })}
            />

            {/* CHECK-IN LOCATION (Click to open Map Picker) */}
            <FieldLabel text="Check-In Location (Tap to Pin on Map)" textMuted={textMuted} />
            <div
              onClick={() => setMapPickerTarget('checkin')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setMapPickerTarget('checkin');
                }
              }}
              style={{
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${
                  editingRecord.check_in_location ? '#16A34A60' : border
                }`,
                background: surfaceBg,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  marginBottom: editingRecord.check_in_location ? '6px' : 0,
                }}
              >
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: editingRecord.check_in_location ? textPrimary : textMuted,
                    lineHeight: 1.4,
                    flex: 1,
                  }}
                >
                  {editingRecord.check_in_location
                    ? `📍 ${editingRecord.check_in_location}`
                    : 'Tap to search & pin Check-In location on map'}
                </span>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: 'rgba(22, 163, 74, 0.14)',
                    color: '#16A34A',
                    fontSize: '10px',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                  }}
                >
                  🗺️ Map
                </span>
              </div>
              {editingRecord.check_in_gps && (
                <div style={{ fontSize: '10px', color: textMuted, fontWeight: 600 }}>
                  🌐 GPS: {editingRecord.check_in_gps}
                </div>
              )}
            </div>

            {/* CHECK-OUT LOCATION + ONE-TAP COPY BUTTON */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '12px',
                marginBottom: '6px',
              }}
            >
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Check-Out Location
              </span>
              {editingRecord.check_in_location && (
                <button
                  type="button"
                  onClick={copyCheckInToCheckOut}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: `1px solid ${border}`,
                    background: surfaceBg,
                    color: textSecondary,
                    fontSize: '9.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  📋 Same as Check-In
                </button>
              )}
            </div>
            <div
              onClick={() => setMapPickerTarget('checkout')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setMapPickerTarget('checkout');
                }
              }}
              style={{
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${
                  editingRecord.check_out_location ? THEME.red + '60' : border
                }`,
                background: surfaceBg,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  marginBottom: editingRecord.check_out_location ? '6px' : 0,
                }}
              >
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: editingRecord.check_out_location ? textPrimary : textMuted,
                    lineHeight: 1.4,
                    flex: 1,
                  }}
                >
                  {editingRecord.check_out_location
                    ? `📍 ${editingRecord.check_out_location}`
                    : 'Tap to search & pin Check-Out location on map'}
                </span>
                <span
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    background: THEME.red + '18',
                    color: THEME.red,
                    fontSize: '10px',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                  }}
                >
                  🗺️ Map
                </span>
              </div>
              {editingRecord.check_out_gps && (
                <div style={{ fontSize: '10px', color: textMuted, fontWeight: 600 }}>
                  🌐 GPS: {editingRecord.check_out_gps}
                </div>
              )}
            </div>

            {/* REPORTING LOCATION */}
            <FieldLabel text="Reporting Location" textMuted={textMuted} />
            <input
              type="text"
              value={editingRecord.reporting_location ?? ''}
              onChange={(e) =>
                updateEditField('reporting_location', e.target.value)
              }
              placeholder="e.g. Head Office"
              style={inputStyle({ cardBg, textPrimary, border })}
            />

            {/* WORK COMPLETED & PROJECTS */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '14px',
                marginBottom: '6px',
              }}
            >
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Work Completed & Projects ({(editingRecord._projects || []).length}/6)
              </span>
              {(editingRecord._projects || []).length < 6 && (
                <button
                  type="button"
                  onClick={addProjectSlot}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '8px',
                    border: '1px solid rgba(22, 163, 74, 0.35)',
                    background: 'rgba(22, 163, 74, 0.12)',
                    color: '#16A34A',
                    fontSize: '10px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  + Add Project
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {(editingRecord._projects || []).map((proj, pIdx) => (
                <div
                  key={pIdx}
                  style={{
                    padding: '10px 12px',
                    borderRadius: THEME.radiusMd,
                    border: `1px solid ${border}`,
                    background: surfaceBg,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: '#16A34A',
                      }}
                    >
                      Project {pIdx + 1}
                    </span>
                    {(editingRecord._projects || []).length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeProjectSlot(pIdx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: THEME.red,
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={proj.name || ''}
                    onChange={(e) =>
                      updateProjectItem(pIdx, 'name', e.target.value)
                    }
                    placeholder="Project Code / Name"
                    style={{
                      ...inputStyle({ cardBg, textPrimary, border }),
                      marginBottom: '6px',
                      padding: '9px 12px',
                      fontSize: '12px',
                    }}
                  />
                  <textarea
                    value={proj.details || ''}
                    onChange={(e) =>
                      updateProjectItem(pIdx, 'details', e.target.value)
                    }
                    rows={2}
                    placeholder="Work completed details..."
                    style={{
                      ...inputStyle({ cardBg, textPrimary, border }),
                      resize: 'vertical',
                      minHeight: '54px',
                      padding: '9px 12px',
                      fontSize: '12px',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* REMARKS */}
            <FieldLabel text="Remarks" textMuted={textMuted} />
            <textarea
              value={editingRecord.remarks ?? ''}
              onChange={(e) => updateEditField('remarks', e.target.value)}
              rows={2}
              placeholder="Optional admin remarks"
              style={{
                ...inputStyle({ cardBg, textPrimary, border }),
                resize: 'vertical',
                minHeight: '60px',
              }}
            />

            <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
              <button
                type="button"
                onClick={closeEdit}
                disabled={saving}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: saving ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={saving}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: saving
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: saving ? 'not-allowed' : 'pointer',
                  boxShadow: saving
                    ? 'none'
                    : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {saving
                  ? 'Saving…'
                  : editingRecord._isNew
                  ? 'Add Attendance'
                  : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INTERACTIVE MAP PICKER MODAL */}
      <MapLocationPickerModal
        isOpen={!!mapPickerTarget}
        title={
          mapPickerTarget === 'checkin'
            ? 'Pin Check-In Location'
            : 'Pin Check-Out Location'
        }
        initialGps={
          mapPickerTarget === 'checkin'
            ? editingRecord?.check_in_gps
            : editingRecord?.check_out_gps
        }
        initialAddress={
          mapPickerTarget === 'checkin'
            ? editingRecord?.check_in_location
            : editingRecord?.check_out_location
        }
        onClose={() => setMapPickerTarget(null)}
        onConfirm={({ address, gps }) => {
          if (mapPickerTarget === 'checkin') {
            setEditingRecord((prev) => ({
              ...prev,
              check_in_location: address,
              check_in_gps: gps,
            }));
          } else if (mapPickerTarget === 'checkout') {
            setEditingRecord((prev) => ({
              ...prev,
              check_out_location: address,
              check_out_gps: gps,
            }));
          }
          setMapPickerTarget(null);
          toast.success('Exact location & GPS pinned!');
        }}
        cardBg={cardBg}
        textPrimary={textPrimary}
        textSecondary={textSecondary}
        textMuted={textMuted}
        border={border}
        dark={dark}
      />

      <BottomNavigation theme={theme} />
    </div>
  );
};

// ============================================
// HELPER COMPONENTS
// ============================================
const EmptyCard = ({ icon, title, subtitle, cardBg, border, textSecondary }) => (
  <div
    style={{
      padding: '48px 24px',
      textAlign: 'center',
      background: cardBg,
      borderRadius: THEME.radiusLg,
      border: `1px solid ${border}`,
    }}
  >
    <div style={{ fontSize: '44px', marginBottom: '12px' }}>{icon}</div>
    <p
      style={{
        fontSize: '14px',
        fontWeight: 700,
        color: textSecondary,
        margin: 0,
      }}
    >
      {title}
    </p>
    <p
      style={{
        fontSize: '11px',
        color: textSecondary,
        marginTop: 4,
        opacity: 0.7,
      }}
    >
      {subtitle}
    </p>
  </div>
);

const RecordCard = ({
  rec,
  cardBg,
  textPrimary,
  textMuted,
  border,
  cardShadow,
  onEdit,
  onDelete,
  deleting,
}) => {
  const color = statusColor(rec.status);
  const short = statusShort(rec.status);
  const day = rec.attendance_date?.split('-')[2] || '?';
  const dayName = getDayName(rec.attendance_date);

  return (
    <div
      style={{
        background: cardBg,
        borderRadius: THEME.radiusLg,
        padding: '14px',
        marginBottom: '10px',
        border: `1px solid ${border}`,
        boxShadow: cardShadow,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Day badge */}
        <div
          style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: color + '18',
            border: `1.5px solid ${color}40`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              fontSize: '16px',
              fontWeight: 900,
              color,
              lineHeight: 1,
            }}
          >
            {day}
          </div>
          <div
            style={{
              fontSize: '9px',
              fontWeight: 800,
              color,
              opacity: 0.85,
              marginTop: '2px',
              textTransform: 'uppercase',
              letterSpacing: '0.4px',
            }}
          >
            {dayName}
          </div>
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              marginBottom: '4px',
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                padding: '3px 9px',
                borderRadius: '6px',
                fontSize: '10px',
                fontWeight: 800,
                background: color + '18',
                color,
                border: `1px solid ${color}30`,
                letterSpacing: '0.3px',
              }}
            >
              {short}
            </span>
            <span
              style={{ fontSize: '11px', fontWeight: 700, color: textPrimary }}
            >
              {rec.attendance_date}
            </span>
          </div>

          <div
            style={{
              fontSize: '10px',
              color: textMuted,
              fontWeight: 600,
              display: 'flex',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            {rec.check_in_time && (
              <span>IN: {String(rec.check_in_time).slice(0, 5)}</span>
            )}
            {rec.check_out_time && (
              <span>OUT: {String(rec.check_out_time).slice(0, 5)}</span>
            )}
            {rec.working_hours != null && <span>⏱ {rec.working_hours}h</span>}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={onEdit}
            aria-label="Edit"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: `1px solid ${border}`,
              background: 'transparent',
              color: '#16A34A',
              fontSize: '14px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✏️
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={deleting}
            aria-label="Delete"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: `1px solid ${THEME.red}40`,
              background: 'transparent',
              color: THEME.red,
              fontSize: '14px',
              cursor: deleting ? 'not-allowed' : 'pointer',
              opacity: deleting ? 0.5 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {deleting ? '⏳' : '🗑️'}
          </button>
        </div>
      </div>
    </div>
  );
};

const FieldLabel = ({ text, textMuted }) => (
  <label
    style={{
      display: 'block',
      fontSize: '10px',
      fontWeight: 800,
      color: textMuted,
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
      marginTop: '12px',
      marginBottom: '6px',
    }}
  >
    {text}
  </label>
);

// ============================================
// STYLE HELPERS
// ============================================
const selectStyle = ({ cardBg, textPrimary, border }) => ({
  width: '100%',
  padding: '12px 14px',
  borderRadius: THEME.radiusMd,
  border: `1px solid ${border}`,
  background: cardBg,
  color: textPrimary,
  fontSize: '13px',
  fontWeight: 600,
  outline: 'none',
  fontFamily: THEME.font,
  cursor: 'pointer',
  appearance: 'none',
  backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 12px center',
  backgroundSize: '16px',
  paddingRight: '38px',
  boxSizing: 'border-box',
});

const inputStyle = ({ cardBg, textPrimary, border }) => ({
  width: '100%',
  padding: '11px 14px',
  borderRadius: THEME.radiusMd,
  border: `1px solid ${border}`,
  background: cardBg,
  color: textPrimary,
  fontSize: '13px',
  fontWeight: 600,
  outline: 'none',
  fontFamily: THEME.font,
  boxSizing: 'border-box',
});

export default AdminAttendanceEditor;