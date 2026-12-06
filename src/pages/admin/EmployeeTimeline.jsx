// src/pages/admin/EmployeeTimeline.jsx
//
// Vision Earth HRMS — Executive Employee Timeline (Google Maps style)
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing Supabase queries, touch swipe gestures, calendar grid, LiveMapPreview & TimelinePDFExporter preserved untouched
// ✅ Prev/Next Employee quick stepper (‹ / ›) + "Jump to Today" shortcut button
// ✅ Daily Shift & Route Summary Strip (Status, Working Hours, Ping Count & Approx. Distance in km)
// ✅ Event Filter Pills (All / Endpoints / Pings) + "Open Full Route in Google Maps" & per-stop Map links

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getTodayIST, formatDate, getMonthName } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import LiveMapPreview, { parseGps } from '../../components/LiveMapPreview';
import TimelinePDFExporter from '../../components/TimelinePDFExporter';

// ============================================
// HELPERS
// ============================================
const pad2 = (n) => String(n).padStart(2, '0');

const dateStrFrom = (year, month, day) =>
  `${year}-${pad2(month)}-${pad2(day)}`;

const toISTDate = (isoOrDate) => {
  try {
    const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    if (isNaN(d.getTime())) return null;
    return d;
  } catch {
    return null;
  }
};

const fmtTimeOnly = (d) => {
  if (!d) return '—';
  try {
    return d.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
};

const fmtDateLong = (dateStr) => {
  try {
    const d = new Date(`${dateStr}T12:00:00+05:30`);
    return d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const addDays = (dateStr, delta) => {
  try {
    const d = new Date(`${dateStr}T12:00:00+05:30`);
    d.setDate(d.getDate() + delta);
    return d.toISOString().slice(0, 10);
  } catch {
    return dateStr;
  }
};

const parseAttendanceTime = (dateStr, timeVal) => {
  if (!timeVal) return null;
  if (typeof timeVal === 'string' && timeVal.includes('T')) {
    const d = new Date(timeVal);
    return isNaN(d.getTime()) ? null : d;
  }
  if (
    typeof timeVal === 'string' &&
    /^\d{1,2}:\d{2}(:\d{2})?$/.test(timeVal.trim())
  ) {
    if (!dateStr) return null;
    const t = timeVal.trim();
    const withSeconds = t.length === 5 ? `${t}:00` : t;
    const d = new Date(`${dateStr}T${withSeconds}+05:30`);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
};

const resolveLocationLabel = (address, gps) => {
  const trimmed = (address || '').trim();
  if (trimmed) return trimmed;
  const parsed = parseGps(gps);
  if (parsed) return `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`;
  return null;
};

// Haversine distance in km between ordered route points
const computeRouteDistanceKm = (pts) => {
  if (!Array.isArray(pts) || pts.length < 2) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  let total = 0;

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (
      typeof a.lat !== 'number' ||
      typeof a.lng !== 'number' ||
      typeof b.lat !== 'number' ||
      typeof b.lng !== 'number'
    ) {
      continue;
    }
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lng - a.lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLon = Math.sin(dLon / 2);
    const h =
      sinLat * sinLat +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
    const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    total += R * c;
  }
  return Math.round(total * 10) / 10;
};

// ============================================
// FETCHERS
// ============================================
const fetchEmployees = async () => {
  const { data, error } = await supabase
    .from('employees')
    .select('id, name, employee_id, company, designation, department')
    .order('name');
  if (error) throw error;
  return data || [];
};

const fetchDayEvents = async (employeeId, dateStr) => {
  if (!employeeId || !dateStr) return { events: [], pingCount: 0, attendance: null, checkInOut: null };

  const dayStart = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
  const dayEnd = new Date(`${dateStr}T23:59:59.999+05:30`).toISOString();

  const [pingsRes, cioRes, attRes] = await Promise.all([
    supabase
      .from('location_pings')
      .select('*')
      .eq('employee_id', employeeId)
      .gte('ping_time', dayStart)
      .lte('ping_time', dayEnd)
      .order('ping_time', { ascending: true }),
    supabase
      .from('check_in_out')
      .select(
        'id, check_in_time, check_out_time, check_in_address, check_out_address, check_in_gps, check_out_gps, status, working_hours'
      )
      .eq('employee_id', employeeId)
      .gte('check_in_time', dayStart)
      .lte('check_in_time', dayEnd)
      .order('check_in_time', { ascending: false })
      .limit(1),
    supabase
      .from('attendance')
      .select(
        'id, attendance_date, status, check_in_time, check_out_time, check_in_location, check_out_location, check_in_gps, check_out_gps, working_hours, remarks'
      )
      .eq('employee_id', employeeId)
      .eq('attendance_date', dateStr)
      .limit(1),
  ]);

  const pingsData = pingsRes.data || [];
  const cio = (cioRes.data && cioRes.data[0]) || null;
  const att = (attRes.data && attRes.data[0]) || null;

  const checkInAddress =
    (cio && cio.check_in_address) ||
    (att && att.check_in_location) ||
    null;
  const checkOutAddress =
    (cio && cio.check_out_address) ||
    (att && att.check_out_location) ||
    null;
  const checkInGps =
    (cio && cio.check_in_gps) || (att && att.check_in_gps) || null;
  const checkOutGps =
    (cio && cio.check_out_gps) || (att && att.check_out_gps) || null;

  const checkInTime =
    (cio && cio.check_in_time) ||
    (att && parseAttendanceTime(dateStr, att.check_in_time));
  const checkOutTime =
    (cio && cio.check_out_time) ||
    (att && parseAttendanceTime(dateStr, att.check_out_time));

  const events = [];

  const ciGps = parseGps(checkInGps);
  if (checkInTime && ciGps) {
    const dt = checkInTime instanceof Date ? checkInTime : new Date(checkInTime);
    if (!isNaN(dt.getTime())) {
      events.push({
        type: 'checkin',
        time: dt.toISOString(),
        lat: ciGps.lat,
        lng: ciGps.lng,
        location_name: resolveLocationLabel(checkInAddress, checkInGps),
      });
    }
  }

  pingsData.forEach((p) => {
    events.push({
      type: 'ping',
      time: p.ping_time,
      lat: p.lat,
      lng: p.lng,
      location_name: p.location_name || null,
    });
  });

  const coGps = parseGps(checkOutGps);
  if (checkOutTime && coGps) {
    const dt =
      checkOutTime instanceof Date ? checkOutTime : new Date(checkOutTime);
    if (!isNaN(dt.getTime())) {
      events.push({
        type: 'checkout',
        time: dt.toISOString(),
        lat: coGps.lat,
        lng: coGps.lng,
        location_name: resolveLocationLabel(checkOutAddress, checkOutGps),
      });
    }
  }

  events.sort((a, b) => new Date(a.time) - new Date(b.time));

  return {
    events,
    pingCount: pingsData.length,
    attendance: att,
    checkInOut: cio,
  };
};

const fetchMonthActivity = async (employeeId, year, month) => {
  if (!employeeId) return new Set();
  const mm = pad2(month);
  const startDate = `${year}-${mm}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endDate = `${year}-${mm}-${pad2(lastDay)}`;
  const dayStart = new Date(`${startDate}T00:00:00+05:30`).toISOString();
  const dayEnd = new Date(`${endDate}T23:59:59.999+05:30`).toISOString();

  const set = new Set();

  try {
    const [pingsRes, cioRes, attRes] = await Promise.all([
      supabase
        .from('location_pings')
        .select('ping_time')
        .eq('employee_id', employeeId)
        .gte('ping_time', dayStart)
        .lte('ping_time', dayEnd),
      supabase
        .from('check_in_out')
        .select('check_in_time')
        .eq('employee_id', employeeId)
        .gte('check_in_time', dayStart)
        .lte('check_in_time', dayEnd),
      supabase
        .from('attendance')
        .select('attendance_date')
        .eq('employee_id', employeeId)
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate),
    ]);

    const istDate = (iso) => {
      try {
        return new Date(iso).toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kolkata',
        });
      } catch {
        return null;
      }
    };

    (pingsRes.data || []).forEach((p) => {
      const d = istDate(p.ping_time);
      if (d) set.add(d);
    });
    (cioRes.data || []).forEach((c) => {
      const d = istDate(c.check_in_time);
      if (d) set.add(d);
    });
    (attRes.data || []).forEach((a) => {
      if (a.attendance_date) set.add(a.attendance_date);
    });
  } catch (err) {
    console.warn('fetchMonthActivity failed:', err);
  }

  return set;
};

// ============================================
// CALENDAR GRID
// ============================================
const buildCalendarDays = (year, month) => {
  const firstOfMonth = new Date(year, month - 1, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

// ============================================
// MAIN COMPONENT
// ============================================
export const AdminEmployeeTimeline = () => {
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  const todayIST = getTodayIST();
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

  const [employees, setEmployees] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayIST);

  const [showEmpDropdown, setShowEmpDropdown] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  const empDropdownRef = useRef(null);

  const [calMonth, setCalMonth] = useState(_istMonth);
  const [calYear, setCalYear] = useState(_istYear);
  const [monthActivity, setMonthActivity] = useState(new Set());

  const [events, setEvents] = useState([]);
  const [dayMeta, setDayMeta] = useState({
    pingCount: 0,
    attendance: null,
    checkInOut: null,
  });
  const [eventFilter, setEventFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  const [showCalendar, setShowCalendar] = useState(true);

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);
  const swiping = useRef(false);

  // Harmonized Slate/Navy Dark Theme Colors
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

  const selectedEmployeeObj = useMemo(
    () => employees.find((e) => e.id === selectedEmployee) || null,
    [employees, selectedEmployee]
  );

  const currentEmpIndex = useMemo(
    () => employees.findIndex((e) => e.id === selectedEmployee),
    [employees, selectedEmployee]
  );

  const handleStepEmployee = (delta) => {
    if (employees.length === 0) return;
    if (currentEmpIndex === -1) {
      setSelectedEmployee(employees[0].id);
      return;
    }
    const nextIdx =
      (currentEmpIndex + delta + employees.length) % employees.length;
    setSelectedEmployee(employees[nextIdx].id);
  };

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchEmployees();
        setEmployees(list);
        if (list.length > 0) {
          setSelectedEmployee((prev) => prev || list[0].id);
        }
      } catch (err) {
        console.error('fetchEmployees failed:', err);
        toast.error('Failed to load employees');
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedEmployee) return;
    (async () => {
      const set = await fetchMonthActivity(
        selectedEmployee,
        calYear,
        calMonth
      );
      setMonthActivity(set);
    })();
  }, [selectedEmployee, calYear, calMonth]);

  const loadDay = useCallback(
    async (dateStr) => {
      if (!selectedEmployee || !dateStr) return;
      setLoading(true);
      try {
        const res = await fetchDayEvents(selectedEmployee, dateStr);
        setEvents(res.events || []);
        setDayMeta({
          pingCount: res.pingCount || 0,
          attendance: res.attendance || null,
          checkInOut: res.checkInOut || null,
        });
      } catch (err) {
        console.error('loadDay failed:', err);
        setEvents([]);
        setDayMeta({ pingCount: 0, attendance: null, checkInOut: null });
      } finally {
        setLoading(false);
      }
    },
    [selectedEmployee]
  );

  useEffect(() => {
    loadDay(selectedDate);
  }, [selectedDate, loadDay]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (
        empDropdownRef.current &&
        !empDropdownRef.current.contains(e.target)
      ) {
        setShowEmpDropdown(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, []);

  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchStartX.current = t.clientX;
    touchStartY.current = t.clientY;
    swiping.current = false;
  };

  const onTouchMove = (e) => {
    if (touchStartX.current == null) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartX.current;
    const dy = t.clientY - touchStartY.current;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      swiping.current = true;
    }
  };

  const onTouchEnd = (e) => {
    if (!swiping.current) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }
    const t = e.changedTouches[0];
    const dx = t.clientX - (touchStartX.current || 0);
    if (dx < -60) {
      const next = addDays(selectedDate, 1);
      if (next <= todayIST) {
        setSelectedDate(next);
      } else {
        toast('Already at today', { icon: '📅' });
      }
    } else if (dx > 60) {
      setSelectedDate(addDays(selectedDate, -1));
    }
    touchStartX.current = null;
    touchStartY.current = null;
    swiping.current = false;
  };

  const onCellClick = (day) => {
    if (!day) return;
    const ds = dateStrFrom(calYear, calMonth, day);
    if (ds > todayIST) return;
    setSelectedDate(ds);
  };

  const jumpToToday = () => {
    setSelectedDate(todayIST);
    setCalMonth(_istMonth);
    setCalYear(_istYear);
  };

  // Route metrics & Google Maps external launcher
  const routeDistanceKm = useMemo(
    () => computeRouteDistanceKm(events),
    [events]
  );

  const visibleEvents = useMemo(() => {
    if (eventFilter === 'endpoints') {
      return events.filter(
        (e) => e.type === 'checkin' || e.type === 'checkout'
      );
    }
    if (eventFilter === 'pings') {
      return events.filter((e) => e.type === 'ping');
    }
    return events;
  }, [events, eventFilter]);

  const handleOpenFullRouteInGoogleMaps = () => {
    const validPts = events.filter(
      (e) => typeof e.lat === 'number' && typeof e.lng === 'number'
    );
    if (validPts.length === 0) return;

    if (validPts.length === 1) {
      const p = validPts[0];
      window.open(
        `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`,
        '_blank',
        'noopener,noreferrer'
      );
      return;
    }

    const origin = `${validPts[0].lat},${validPts[0].lng}`;
    const destination = `${validPts[validPts.length - 1].lat},${
      validPts[validPts.length - 1].lng
    }`;
    const middle = validPts.slice(1, -1).slice(0, 8);
    const waypointsParam =
      middle.length > 0
        ? `&waypoints=${encodeURIComponent(
            middle.map((m) => `${m.lat},${m.lng}`).join('|')
          )}`
        : '';

    window.open(
      `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
        origin
      )}&destination=${encodeURIComponent(destination)}${waypointsParam}&travelmode=driving`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const isToday = selectedDate === todayIST;
  const selectedDayEvents = events.length;
  const prevDay = addDays(selectedDate, -1);
  const nextDay = addDays(selectedDate, 1);
  const canGoNext = nextDay <= todayIST;

  const selectedEmployeeName = selectedEmployeeObj?.name || '';
  const workingHoursVal =
    dayMeta.attendance?.working_hours ?? dayMeta.checkInOut?.working_hours ?? null;
  const shiftStatusVal =
    dayMeta.attendance?.status || dayMeta.checkInOut?.status || null;

  const handleSelectEmployee = (emp) => {
    setSelectedEmployee(emp.id);
    setShowEmpDropdown(false);
    setEmpSearch('');
  };

  const toggleEmpDropdown = () => {
    setShowEmpDropdown((v) => {
      if (!v) setEmpSearch('');
      return !v;
    });
  };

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
            overflow: 'visible',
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
              borderRadius: '26px 26px 0 0',
              background:
                'linear-gradient(90deg, #65A30D 0%, #22C55E 50%, #15803D 100%)',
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
                  TIMELINE MAP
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
                  EMPLOYEE ROUTE
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TimelinePDFExporter
                employeeId={selectedEmployee}
                employeeName={selectedEmployeeName}
              />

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
          </div>

          {/* Searchable Employee Dropdown + Prev/Next Employee Stepper */}
          <div
            style={{
              display: 'flex',
              gap: '6px',
              alignItems: 'stretch',
              position: 'relative',
              zIndex: 20,
            }}
          >
            <div
              ref={empDropdownRef}
              style={{ position: 'relative', flex: 1, minWidth: 0 }}
            >
              <div
                onClick={toggleEmpDropdown}
                style={{
                  width: '100%',
                  padding: '11px 12px',
                  borderRadius: '13px',
                  border: dark
                    ? '1px solid rgba(74, 222, 128, 0.25)'
                    : '1px solid #BBF7D0',
                  background: dark ? 'rgba(15, 23, 42, 0.65)' : '#FFFFFF',
                  color: textPrimary,
                  fontSize: '13px',
                  fontWeight: 700,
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
                  {selectedEmployeeObj
                    ? `${selectedEmployeeObj.name} (${selectedEmployeeObj.employee_id})`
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
                    boxShadow: '0 12px 32px rgba(2, 6, 23, 0.35)',
                    zIndex: 50,
                    maxHeight: '340px',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: '8px',
                      borderBottom: `1px solid ${border}`,
                    }}
                  >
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
                        const isSel = selectedEmployee === emp.id;
                        return (
                          <div
                            key={emp.id}
                            onClick={() => handleSelectEmployee(emp)}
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
                    width: '36px',
                    borderRadius: '13px',
                    border: dark
                      ? '1px solid rgba(74, 222, 128, 0.25)'
                      : '1px solid #BBF7D0',
                    background: dark ? 'rgba(15, 23, 42, 0.65)' : '#FFFFFF',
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
                    width: '36px',
                    borderRadius: '13px',
                    border: dark
                      ? '1px solid rgba(74, 222, 128, 0.25)'
                      : '1px solid #BBF7D0',
                    background: dark ? 'rgba(15, 23, 42, 0.65)' : '#FFFFFF',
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
      </div>

      {/* MONTH + CALENDAR */}
      {selectedEmployee && (
        <div style={{ padding: '0 16px 12px' }}>
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
              boxShadow: cardShadow,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderBottom: `1px solid ${border}`,
                gap: '8px',
              }}
            >
              <button
                onClick={() => {
                  let m = calMonth - 1;
                  let y = calYear;
                  if (m < 1) {
                    m = 12;
                    y -= 1;
                  }
                  setCalMonth(m);
                  setCalYear(y);
                }}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textPrimary,
                  fontSize: '15px',
                  cursor: 'pointer',
                }}
              >
                ‹
              </button>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <button
                  onClick={() => setShowCalendar((v) => !v)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '14px',
                    fontWeight: 800,
                    color: textPrimary,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                    letterSpacing: '0.3px',
                  }}
                >
                  {getMonthName(calMonth)} {calYear}{' '}
                  <span style={{ fontSize: '10px', color: textMuted }}>
                    {showCalendar ? '▲' : '▼'}
                  </span>
                </button>

                {!isToday && (
                  <button
                    type="button"
                    onClick={jumpToToday}
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      border: '1px solid rgba(22, 163, 74, 0.35)',
                      background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
                      color: dark ? '#4ADE80' : '#15803D',
                      fontSize: '10px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                    }}
                  >
                    Today
                  </button>
                )}
              </div>

              <button
                onClick={() => {
                  let m = calMonth + 1;
                  let y = calYear;
                  if (m > 12) {
                    m = 1;
                    y += 1;
                  }
                  setCalMonth(m);
                  setCalYear(y);
                }}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textPrimary,
                  fontSize: '15px',
                  cursor: 'pointer',
                }}
              >
                ›
              </button>
            </div>

            {showCalendar && (
              <div style={{ padding: '10px 12px 14px' }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: '4px',
                    marginBottom: '6px',
                  }}
                >
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                    <div
                      key={i}
                      style={{
                        textAlign: 'center',
                        fontSize: '10px',
                        fontWeight: 800,
                        color: textMuted,
                        letterSpacing: '0.5px',
                      }}
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: '4px',
                  }}
                >
                  {buildCalendarDays(calYear, calMonth).map((day, i) => {
                    if (day === null) {
                      return <div key={i} style={{ height: '34px' }} />;
                    }
                    const ds = dateStrFrom(calYear, calMonth, day);
                    const hasData = monthActivity.has(ds);
                    const isSelected = ds === selectedDate;
                    const isTodayCell = ds === todayIST;
                    const isFuture = ds > todayIST;

                    return (
                      <button
                        key={i}
                        onClick={() => onCellClick(day)}
                        disabled={isFuture}
                        style={{
                          height: '34px',
                          borderRadius: '10px',
                          border: isSelected
                            ? `1.5px solid ${THEME.purple}`
                            : isTodayCell
                            ? '1.5px solid #16A34A'
                            : `1px solid ${border}`,
                          background: isSelected
                            ? THEME.purple + '18'
                            : 'transparent',
                          color: isFuture
                            ? textMuted
                            : isSelected
                            ? THEME.purple
                            : textPrimary,
                          fontSize: '11px',
                          fontWeight: isSelected ? 900 : 600,
                          cursor: isFuture ? 'not-allowed' : 'pointer',
                          position: 'relative',
                          fontFamily: THEME.font,
                          padding: 0,
                          opacity: isFuture ? 0.4 : 1,
                        }}
                      >
                        {day}
                        {hasData && (
                          <div
                            style={{
                              position: 'absolute',
                              bottom: 3,
                              left: '50%',
                              transform: 'translateX(-50%)',
                              width: 4,
                              height: 4,
                              borderRadius: '50%',
                              background: isSelected ? THEME.purple : '#16A34A',
                              boxShadow: `0 0 5px ${
                                isSelected ? THEME.purple : '#16A34A'
                              }80`,
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* DAY NAV + SUMMARY + MAP (swipe target) */}
      {selectedEmployee && (
        <div
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          style={{
            padding: '0 16px 12px',
            touchAction: 'pan-y',
            userSelect: 'none',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '10px',
              background: cardBg,
              border: `1px solid ${border}`,
              borderRadius: THEME.radiusMd,
              padding: '8px 12px',
              boxShadow: cardShadow,
            }}
          >
            <button
              onClick={() => setSelectedDate(prevDay)}
              title={`Previous day · ${formatDate(prevDay)}`}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                border: 'none',
                background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
                color: '#16A34A',
                fontSize: '15px',
                cursor: 'pointer',
                fontWeight: 800,
              }}
            >
              ‹
            </button>

            <div style={{ textAlign: 'center', flex: 1 }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 900,
                  color: textPrimary,
                  letterSpacing: '0.2px',
                }}
              >
                {isToday ? '📅 Today' : fmtDateLong(selectedDate)}
              </div>

              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 600,
                  color: textMuted,
                  marginTop: 2,
                }}
              >
                ‹ {formatDate(prevDay)} · {formatDate(nextDay)} ›
              </div>
            </div>

            <button
              onClick={() => {
                if (canGoNext) setSelectedDate(nextDay);
                else toast('Already at today', { icon: '📅' });
              }}
              disabled={!canGoNext}
              title={
                canGoNext
                  ? `Next day · ${formatDate(nextDay)}`
                  : 'Already at today'
              }
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                border: 'none',
                background: canGoNext
                  ? dark
                    ? 'rgba(22, 163, 74, 0.16)'
                    : '#DCFCE7'
                  : 'transparent',
                color: canGoNext ? '#16A34A' : textMuted,
                fontSize: '15px',
                cursor: canGoNext ? 'pointer' : 'not-allowed',
                fontWeight: 800,
                opacity: canGoNext ? 1 : 0.4,
              }}
            >
              ›
            </button>
          </div>

          {/* DAILY ROUTE & SHIFT SUMMARY STRIP */}
          {!loading && (events.length > 0 || shiftStatusVal) && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '6px',
                marginBottom: '10px',
              }}
            >
              {[
                {
                  label: 'Status',
                  value: shiftStatusVal || 'Active',
                  color: '#16A34A',
                },
                {
                  label: 'Hours',
                  value: workingHoursVal != null ? `${workingHoursVal}h` : '—',
                  color: '#0EA5E9',
                },
                {
                  label: 'Pings',
                  value: `${dayMeta.pingCount}`,
                  color: '#8B5CF6',
                },
                {
                  label: 'Distance',
                  value: routeDistanceKm > 0 ? `${routeDistanceKm} km` : '—',
                  color: '#F59E0B',
                },
              ].map((m, idx) => (
                <div
                  key={idx}
                  style={{
                    background: cardBg,
                    border: `1px solid ${border}`,
                    borderRadius: '12px',
                    padding: '8px 6px',
                    textAlign: 'center',
                    boxShadow: cardShadow,
                  }}
                >
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 900,
                      color: m.color,
                      lineHeight: 1.15,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {m.value}
                  </div>
                  <div
                    style={{
                      fontSize: '8.5px',
                      fontWeight: 700,
                      color: textMuted,
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      marginTop: '2px',
                    }}
                  >
                    {m.label}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              background: cardBg,
              border: `1px solid ${border}`,
              borderRadius: THEME.radiusLg,
              overflow: 'hidden',
              boxShadow: cardShadow,
              marginBottom: '12px',
            }}
          >
            {loading ? (
              <div
                style={{
                  padding: '80px 20px',
                  textAlign: 'center',
                  color: textSecondary,
                  fontSize: '12px',
                }}
              >
                ⏳ Loading map…
              </div>
            ) : events.length === 0 ? (
              <div style={{ padding: '60px 20px', textAlign: 'center' }}>
                <div style={{ fontSize: '42px', marginBottom: '10px' }}>🗺️</div>
                <div
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    color: textSecondary,
                  }}
                >
                  No location data on this day
                </div>
                <div style={{ fontSize: '11px', color: textMuted, marginTop: 4 }}>
                  Use the arrows or swipe to explore other days
                </div>
              </div>
            ) : (
              <LiveMapPreview route={events} height={260} onPing={null} />
            )}
          </div>
        </div>
      )}

      {/* EVENT LIST */}
      {selectedEmployee && !loading && events.length > 0 && (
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
                fontWeight: 900,
                color: textPrimary,
                letterSpacing: '0.3px',
                textTransform: 'uppercase',
              }}
            >
              📍 Route Events ({visibleEvents.length}/{selectedDayEvents})
            </div>

            <button
              type="button"
              onClick={handleOpenFullRouteInGoogleMaps}
              style={{
                padding: '5px 10px',
                borderRadius: '999px',
                border: '1px solid rgba(14, 165, 233, 0.35)',
                background: 'rgba(14, 165, 233, 0.12)',
                color: '#0EA5E9',
                fontSize: '10px',
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: THEME.font,
                whiteSpace: 'nowrap',
              }}
            >
              🗺️ Open in Maps ↗
            </button>
          </div>

          {/* Event Type Filter Pills */}
          <div
            style={{
              display: 'flex',
              gap: '6px',
              marginBottom: '10px',
            }}
          >
            {[
              { key: 'all', label: `All (${events.length})` },
              { key: 'endpoints', label: 'Check-In / Out' },
              { key: 'pings', label: `Pings (${dayMeta.pingCount})` },
            ].map((tab) => {
              const active = eventFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setEventFilter(tab.key)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '999px',
                    border: `1px solid ${active ? '#16A34A' : border}`,
                    background: active
                      ? 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)'
                      : cardBg,
                    color: active ? '#FFFFFF' : textSecondary,
                    fontSize: '10.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            style={{
              background: cardBg,
              border: `1px solid ${border}`,
              borderRadius: THEME.radiusLg,
              padding: '14px',
              boxShadow: cardShadow,
            }}
          >
            {visibleEvents.map((e, i) => {
              const isCheckin = e.type === 'checkin';
              const isCheckout = e.type === 'checkout';
              const dotColor = isCheckin
                ? '#16A34A'
                : isCheckout
                ? THEME.red
                : THEME.purple;
              const dotIcon = isCheckin ? '✓' : isCheckout ? '↑' : '•';
              const label = isCheckin
                ? 'Checked In'
                : isCheckout
                ? 'Checked Out'
                : 'Location Ping';
              const badgeLabel = isCheckin
                ? 'Check In'
                : isCheckout
                ? 'Check Out'
                : 'Ping';
              const timeDisplay = fmtTimeOnly(toISTDate(e.time));
              const hasCoords =
                typeof e.lat === 'number' && typeof e.lng === 'number';

              return (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    gap: 12,
                    paddingBottom: i < visibleEvents.length - 1 ? 14 : 0,
                    position: 'relative',
                  }}
                >
                  {i < visibleEvents.length - 1 && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 11,
                        top: 26,
                        bottom: 0,
                        width: 2,
                        background: dark
                          ? 'rgba(255,255,255,0.1)'
                          : 'rgba(0,0,0,0.08)',
                      }}
                    />
                  )}

                  <div
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: dotColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#FFF',
                      fontSize: 11,
                      fontWeight: 800,
                      flexShrink: 0,
                      zIndex: 1,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    }}
                  >
                    {dotIcon}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: textPrimary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>{label}</span>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: textMuted,
                        }}
                      >
                        {timeDisplay}
                      </span>
                      <span
                        style={{
                          fontSize: 9,
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: 6,
                          background: dotColor + '18',
                          color: dotColor,
                          border: `1px solid ${dotColor}30`,
                        }}
                      >
                        {badgeLabel}
                      </span>
                      {hasCoords && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open stop in Google Maps"
                          style={{
                            marginLeft: 'auto',
                            fontSize: 10,
                            fontWeight: 800,
                            color: '#0EA5E9',
                            textDecoration: 'none',
                          }}
                        >
                          Map ↗
                        </a>
                      )}
                    </div>

                    {e.location_name ? (
                      <div
                        style={{
                          fontSize: 11,
                          color: textSecondary,
                          marginTop: 3,
                          lineHeight: 1.4,
                          wordBreak: 'break-word',
                        }}
                      >
                        📍 {e.location_name}
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: 11,
                          color: textMuted,
                          marginTop: 3,
                          fontStyle: 'italic',
                        }}
                      >
                        📍 Address not available
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default AdminEmployeeTimeline;