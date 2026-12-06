// src/pages/employee/Report.jsx
//
// Vision Earth HRMS — Executive Attendance Report
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ Interactive pie chart — click a slice to see dates
// ✅ Forgot entries show "forgot on X, resolved on Y"
// ✅ Holiday & Weekly Off pattern badges (plain & striped-on-worked) preserved untouched

import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName, formatDate } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

export const Report = () => {
  const { theme, toggleDark } = useTheme();
  const { user } = useAuth();
  const dark = isDark(theme);

  const [reportData, setReportData] = useState([]);
  const [rawAttendance, setRawAttendance] = useState([]);
  const [rawCheckins, setRawCheckins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [view, setView] = useState('table');

  const [holidaysMap, setHolidaysMap] = useState({});

  const [sliceModal, setSliceModal] = useState({
    open: false,
    statusKey: null,
    statusCode: null,
    statusLabel: '',
    statusColor: '#000',
  });

  const statusColors = {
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

  const statusLabels = {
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

  const statusFullNames = {
    P: 'Present',
    Present: 'Present',
    A: 'Absent',
    Absent: 'Absent',
    D: 'Delayed',
    Delayed: 'Delayed',
    B: 'Beyond Delay',
    'Beyond Delay': 'Beyond Delay',
    L: 'Leave',
    Leave: 'Leave',
    F: 'Forgot Out',
    Forgotten: 'Forgot Out',
  };

  const ALL_STATUSES = [
    { name: 'Present', key: 'present', color: '#16A34A', code: 'P' },
    { name: 'Delayed', key: 'delayed', color: '#F59E0B', code: 'D' },
    { name: 'Beyond Delay', key: 'beyondDelay', color: '#DC2626', code: 'B' },
    { name: 'Absent', key: 'absent', color: '#EF4444', code: 'A' },
    { name: 'Leave', key: 'leave', color: '#3B82F6', code: 'L' },
    { name: 'Forgot Out', key: 'forgotten', color: '#F97316', code: 'F' },
  ];

  // Color of the stripes when a holiday cell ALSO has a status
  const holidayStripeColors = {
    P: '#16A34A',
    Present: '#16A34A',
    D: '#F59E0B',
    Delayed: '#F59E0B',
    B: '#DC2626',
    'Beyond Delay': '#DC2626',
    L: '#3B82F6',
    Leave: '#3B82F6',
    F: '#F97316',
    Forgotten: '#F97316',
  };

  // Harmonized Slate/Navy Dark Theme Colors
  const pageBg = dark ? '#0F172A' : '#F3F6F5';
  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const surfaceBg = dark ? '#0F172A' : '#F8FAFC';
  const pillTrackBg = dark ? '#1E293B' : '#E2E8F0';
  const pillActiveBg = dark ? '#334155' : '#FFFFFF';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const cardShadow = dark
    ? '0 8px 24px rgba(2, 6, 23, 0.45)'
    : '0 4px 20px rgba(15, 23, 42, 0.04)';

  const getISTDay = (isoString) => {
    if (!isoString) return null;
    try {
      const istDateStr = new Date(isoString).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kolkata',
      });
      return parseInt(istDateStr.split('-')[2], 10);
    } catch {
      return null;
    }
  };

  const getISTDate = (isoString) => {
    if (!isoString) return null;
    try {
      return new Date(isoString).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kolkata',
      });
    } catch {
      return null;
    }
  };

  // ============================================
  // FETCH REPORT DATA
  // ============================================
  const fetchReportData = async () => {
    try {
      setLoading(true);
      const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
      const endDate = `${year}-${String(month).padStart(2, '0')}-${new Date(
        year,
        month,
        0
      ).getDate()}`;

      const { data: empData, error: empError } = await supabase
        .from('employees')
        .select('id, name, employee_id, department')
        .eq('id', user?.id);

      if (empError) throw empError;
      if (!empData || empData.length === 0) {
        setReportData([]);
        setLoading(false);
        return;
      }

      const { data: attData, error: attError } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', user?.id)
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate)
        .order('attendance_date', { ascending: false });

      if (attError) throw attError;

      const mm = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      const monthStartUTC = new Date(`${year}-${mm}-01T00:00:00+05:30`).toISOString();
      const monthEndUTC = new Date(`${year}-${mm}-${dd}T23:59:59.999+05:30`).toISOString();

      const { data: forgottenData, error: forgottenError } = await supabase
        .from('check_in_out')
        .select('id, employee_id, check_in_time, check_out_time, forgotten_checkout')
        .eq('employee_id', user?.id)
        .eq('forgotten_checkout', true)
        .gte('check_in_time', monthStartUTC)
        .lte('check_in_time', monthEndUTC);

      if (forgottenError) {
        console.warn('Forgotten column missing:', forgottenError.message);
      }

      setRawAttendance(attData || []);
      setRawCheckins(forgottenData || []);

      const report = empData.map((emp) => {
        const empAttendance = attData?.filter((a) => a.employee_id === emp.id) || [];
        const empForgotten = (forgottenData || []).filter((f) => f.employee_id === emp.id);

        const present = empAttendance.filter((a) => a.status === 'P' || a.status === 'Present').length;
        const absent = empAttendance.filter((a) => a.status === 'A' || a.status === 'Absent').length;
        const leave = empAttendance.filter((a) => a.status === 'L' || a.status === 'Leave').length;
        const delayed = empAttendance.filter((a) => a.status === 'D' || a.status === 'Delayed').length;
        const beyondDelay = empAttendance.filter((a) => a.status === 'B' || a.status === 'Beyond Delay').length;
        const forgotten = empForgotten.length;
        const forgottenPending = empForgotten.filter((f) => !f.check_out_time).length;
        const total = empAttendance.length;
        const daysInMonth = new Date(year, month, 0).getDate();

        const days = {};

        empAttendance.forEach((a) => {
          if (!a.attendance_date) return;
          const day = parseInt(a.attendance_date.split('-')[2], 10);
          if (day) days[day] = a.status;
        });

        empForgotten.forEach((f) => {
          const day = getISTDay(f.check_in_time);
          if (!day) return;
          const isResolved = !!f.check_out_time;
          if (!isResolved) {
            days[day] = 'F';
          } else if (!days[day]) {
            days[day] = 'F';
          }
        });

        return {
          ...emp,
          present,
          absent,
          leave,
          delayed,
          beyondDelay,
          forgotten,
          forgottenPending,
          total,
          totalDays: daysInMonth,
          days,
        };
      });

      setReportData(report);
    } catch (error) {
      console.error('Error fetching report:', error);
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) fetchReportData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year, user]);

  // ============================================
  // FETCH HOLIDAYS
  // ============================================
  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from('holidays')
        .select('holiday_date, name, type')
        .gte('holiday_date', `${year}-01-01`)
        .lte('holiday_date', `${year}-12-31`);

      const map = {};
      (data || []).forEach((h) => {
        map[h.holiday_date] = { name: h.name, type: h.type || 'Holiday' };
      });
      setHolidaysMap(map);
    };
    load();
  }, [year]);

  // ============================================
  // STATS
  // ============================================
  const getStats = () => {
    const stats = {
      present: 0,
      absent: 0,
      leave: 0,
      delayed: 0,
      beyondDelay: 0,
      forgotten: 0,
      total: 0,
    };
    reportData.forEach((emp) => {
      stats.present += emp.present;
      stats.absent += emp.absent;
      stats.leave += emp.leave;
      stats.delayed += emp.delayed;
      stats.beyondDelay += emp.beyondDelay;
      stats.forgotten += emp.forgotten || 0;
      stats.total += emp.total;
    });
    return stats;
  };

  const stats = getStats();
  const daysInMonth = new Date(year, month, 0).getDate();

  const barChartData = ALL_STATUSES.map((s) => ({
    name: s.name,
    count: stats[s.key] || 0,
    color: s.color,
  }));

  const pieChartData = ALL_STATUSES.map((s) => ({
    name: s.name,
    value: stats[s.key] || 0,
    color: s.color,
    key: s.key,
    code: s.code,
  })).filter((d) => d.value > 0);

  // ============================================
  // GET DATES FOR A STATUS
  // ============================================
  const getSliceDetails = (statusKey, statusCode) => {
    if (statusKey === 'forgotten') {
      return rawCheckins
        .map((f) => {
          const forgotDate = getISTDate(f.check_in_time);
          const resolvedDate = getISTDate(f.check_out_time);
          const resolved = !!f.check_out_time;

          let resolvedStatus = null;
          if (resolved && forgotDate) {
            const attRecord = rawAttendance.find(
              (a) => a.attendance_date === forgotDate
            );
            if (attRecord) resolvedStatus = attRecord.status;
          }

          return {
            forgotDate,
            resolvedDate,
            resolved,
            resolvedStatus,
          };
        })
        .filter((d) => d.forgotDate)
        .sort((a, b) => (a.forgotDate > b.forgotDate ? -1 : 1));
    }

    const matching = rawAttendance.filter((a) => {
      if (statusCode === 'P') return a.status === 'P' || a.status === 'Present';
      if (statusCode === 'D') return a.status === 'D' || a.status === 'Delayed';
      if (statusCode === 'B') return a.status === 'B' || a.status === 'Beyond Delay';
      if (statusCode === 'A') return a.status === 'A' || a.status === 'Absent';
      if (statusCode === 'L') return a.status === 'L' || a.status === 'Leave';
      return false;
    });

    return matching
      .map((a) => ({ date: a.attendance_date }))
      .filter((d) => d.date)
      .sort((a, b) => (a.date > b.date ? -1 : 1));
  };

  const handleSliceClick = (data) => {
    const p = data?.payload ?? data;
    if (!p) return;
    setSliceModal({
      open: true,
      statusKey: p.key,
      statusCode: p.code,
      statusLabel: p.name,
      statusColor: p.color,
    });
  };

  // ============================================
  // BADGE HELPER (holiday + striped-on-worked)
  // ============================================
  const getStatusBadge = (status, day) => {
    if (day) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const holidayData = holidaysMap[dateStr];

      if (holidayData) {
        const isWeeklyOff = holidayData.type === 'Weekly Off';
        const holidayName = holidayData.name;

        const baseColor = isWeeklyOff ? '#F59E0B' : '#8B5CF6';
        const baseBg = isWeeklyOff ? '#F59E0B18' : '#8B5CF618';
        const label = isWeeklyOff ? 'WO' : 'H';

        const stripeColor = status ? holidayStripeColors[status] || null : null;
        const hasPattern = !!stripeColor;

        const background = hasPattern
          ? `repeating-linear-gradient(
              45deg,
              ${stripeColor}55 0px,
              ${stripeColor}55 3px,
              transparent 3px,
              transparent 6px
            ), ${baseBg}`
          : baseBg;

        return (
          <span
            title={
              hasPattern
                ? `${holidayName} — worked (${statusFullNames[status] || status})`
                : `${holidayName} — ${isWeeklyOff ? 'weekly off' : 'holiday'}`
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '26px',
              height: '26px',
              borderRadius: '7px',
              background,
              color: baseColor,
              fontWeight: 800,
              fontSize: isWeeklyOff ? '9px' : '10px',
              border: hasPattern
                ? `1px solid ${stripeColor}80`
                : `1px solid ${baseColor}30`,
            }}
          >
            {label}
          </span>
        );
      }
    }

    if (!status || status === '-') {
      return (
        <span style={{ color: dark ? '#475569' : '#CBD5E1', fontSize: '13px' }}>
          •
        </span>
      );
    }

    const color = statusColors[status] || textMuted;
    const label = statusLabels[status] || status;

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '26px',
          height: '26px',
          borderRadius: '7px',
          background: color + '18',
          color: color,
          fontWeight: 800,
          fontSize: '10px',
          border: `1px solid ${color}30`,
        }}
      >
        {label}
      </span>
    );
  };

  if (loading) {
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
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              border: `4px solid ${THEME.primaryLight}33`,
              borderTopColor: THEME.primary,
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto',
            }}
          />
          <p style={{ marginTop: '16px', color: textSecondary, fontSize: '14px' }}>
            Loading...
          </p>
        </div>
      </div>
    );
  }

  const sliceDetails = sliceModal.open
    ? getSliceDetails(sliceModal.statusKey, sliceModal.statusCode)
    : [];

  const selectBoxStyle = {
    flex: 1,
    padding: '12px 38px 12px 14px',
    borderRadius: '14px',
    border: `1px solid ${border}`,
    background: cardBg,
    color: textPrimary,
    fontSize: '13px',
    fontWeight: 700,
    outline: 'none',
    fontFamily: THEME.font,
    cursor: 'pointer',
    appearance: 'none',
    backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 12px center',
    backgroundSize: '16px',
    boxSizing: 'border-box',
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
                  MONTHLY REPORT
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
                  ATTENDANCE ANALYTICS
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

          {/* Bottom Subtitle & Selected Month Pill */}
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
              📊 Summary & daily attendance matrix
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
      <div style={{ padding: '0 16px 14px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <select
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value, 10))}
            style={selectBoxStyle}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m} style={{ color: '#000', background: '#FFF' }}>
                {getMonthName(m)}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value, 10))}
            style={selectBoxStyle}
          >
            {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((y) => (
              <option key={y} value={y} style={{ color: '#000', background: '#FFF' }}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* CLEAN 3x2 STATS MATRIX */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '10px',
          }}
        >
          {[
            { value: stats.present, label: 'Present', color: '#16A34A' },
            { value: stats.delayed, label: 'Delayed', color: '#F59E0B' },
            { value: stats.beyondDelay, label: 'Beyond', color: '#DC2626' },
            { value: stats.absent, label: 'Absent', color: '#EF4444' },
            { value: stats.leave, label: 'Leave', color: '#3B82F6' },
            { value: stats.forgotten, label: 'Forgot Out', color: '#F97316' },
          ].map((stat, idx) => (
            <div
              key={idx}
              style={{
                background: cardBg,
                borderRadius: '18px',
                padding: '16px 12px 14px',
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
              }}
            >
              <div
                style={{
                  width: '22px',
                  height: '3.5px',
                  borderRadius: '999px',
                  background: stat.color,
                  marginBottom: '10px',
                }}
              />

              <div
                style={{
                  fontSize: '26px',
                  fontWeight: 900,
                  color: textPrimary,
                  lineHeight: 1,
                  marginBottom: '6px',
                  letterSpacing: '-0.8px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {stat.value}
              </div>

              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: stat.color,
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                  lineHeight: 1,
                }}
              >
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* VIEW TOGGLE */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'flex',
            gap: '4px',
            padding: '4px',
            background: pillTrackBg,
            borderRadius: THEME.radiusPill,
            border: `1px solid ${border}`,
          }}
        >
          {[
            { key: 'table', label: 'Table View' },
            { key: 'chart', label: 'Chart View' },
          ].map((v) => {
            const active = view === v.key;
            return (
              <button
                key={v.key}
                onClick={() => setView(v.key)}
                style={{
                  flex: 1,
                  padding: '10px 6px',
                  borderRadius: THEME.radiusPill,
                  border: 'none',
                  background: active ? pillActiveBg : 'transparent',
                  color: active ? '#16A34A' : textSecondary,
                  fontWeight: active ? 800 : 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: active ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
                  fontFamily: THEME.font,
                }}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TABLE VIEW */}
      {view === 'table' && (
        <div style={{ padding: '0 16px 16px' }}>
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
              overflow: 'hidden',
              boxShadow: cardShadow,
            }}
          >
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '12px',
                  minWidth: '700px',
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: surfaceBg,
                      borderBottom: `1px solid ${border}`,
                    }}
                  >
                    <th
                      style={{
                        padding: '12px 10px',
                        textAlign: 'left',
                        fontWeight: 800,
                        color: textSecondary,
                        fontSize: '10px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        position: 'sticky',
                        left: 0,
                        background: surfaceBg,
                        minWidth: '110px',
                        zIndex: 2,
                        borderRight: `1px solid ${border}`,
                      }}
                    >
                      Employee
                    </th>
                    {[
                      { label: 'Total', color: textSecondary, min: '40px' },
                      { label: 'P', color: '#16A34A', min: '28px' },
                      { label: 'A', color: '#EF4444', min: '28px' },
                      { label: 'F', color: '#F97316', min: '30px' },
                      { label: 'D', color: '#F59E0B', min: '28px' },
                      { label: 'B', color: '#DC2626', min: '28px' },
                      { label: 'L', color: '#3B82F6', min: '28px' },
                    ].map((h, i) => (
                      <th
                        key={i}
                        style={{
                          padding: '12px 6px',
                          textAlign: 'center',
                          fontWeight: 800,
                          color: h.color,
                          fontSize: '10px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.3px',
                          minWidth: h.min,
                        }}
                      >
                        {h.label}
                      </th>
                    ))}
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => (
                      <th
                        key={day}
                        style={{
                          padding: '12px 4px',
                          textAlign: 'center',
                          fontWeight: 700,
                          color: textMuted,
                          fontSize: '9px',
                          minWidth: '28px',
                          background: surfaceBg,
                        }}
                      >
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportData.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8 + daysInMonth}
                        style={{
                          padding: '40px',
                          textAlign: 'center',
                          color: textSecondary,
                        }}
                      >
                        <div style={{ fontSize: '40px', marginBottom: '8px' }}>📊</div>
                        <p style={{ fontWeight: 700 }}>No data available</p>
                      </td>
                    </tr>
                  ) : (
                    reportData.map((emp, idx) => (
                      <tr
                        key={emp.id || idx}
                        style={{
                          borderBottom:
                            idx < reportData.length - 1 ? `1px solid ${border}` : 'none',
                          background:
                            idx % 2 === 0
                              ? dark
                                ? 'rgba(255,255,255,0.02)'
                                : '#FAFAFA'
                              : 'transparent',
                        }}
                      >
                        <td
                          style={{
                            padding: '10px 10px',
                            position: 'sticky',
                            left: 0,
                            background:
                              idx % 2 === 0
                                ? dark
                                  ? '#1E293B'
                                  : '#FAFAFA'
                                : cardBg,
                            minWidth: '110px',
                            zIndex: 1,
                            borderRight: `1px solid ${border}`,
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 800,
                              color: textPrimary,
                              fontSize: '12px',
                            }}
                          >
                            {emp.name}
                          </div>
                          <div
                            style={{
                              fontSize: '10px',
                              color: textMuted,
                              fontWeight: 500,
                            }}
                          >
                            {emp.employee_id}
                          </div>
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: textPrimary, fontSize: '12px' }}>
                          {emp.total}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#16A34A', fontSize: '12px' }}>
                          {emp.present}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#EF4444', fontSize: '12px' }}>
                          {emp.absent}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#F97316', fontSize: '12px' }}>
                          {emp.forgotten || 0}
                          {emp.forgottenPending > 0 && (
                            <div style={{ fontSize: '7px', color: '#DC2626', fontWeight: 800, marginTop: '2px' }}>
                              {emp.forgottenPending} pd
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#F59E0B', fontSize: '12px' }}>
                          {emp.delayed}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#DC2626', fontSize: '12px' }}>
                          {emp.beyondDelay}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#3B82F6', fontSize: '12px' }}>
                          {emp.leave}
                        </td>
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => (
                          <td
                            key={day}
                            style={{
                              padding: '6px 2px',
                              textAlign: 'center',
                              fontSize: '11px',
                            }}
                          >
                            {getStatusBadge(emp.days?.[day], day)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Legend */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '14px 16px',
              marginTop: '12px',
              background: cardBg,
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              justifyContent: 'center',
              boxShadow: cardShadow,
            }}
          >
            {[
              { color: '#16A34A', label: 'P - Present' },
              { color: '#EF4444', label: 'A - Absent' },
              { color: '#F97316', label: 'F - Forgot' },
              { color: '#F59E0B', label: 'D - Delayed' },
              { color: '#DC2626', label: 'B - Beyond' },
              { color: '#3B82F6', label: 'L - Leave' },
              { color: '#8B5CF6', label: 'H - Holiday' },
              { color: '#F59E0B', label: 'WO - Weekly Off' },
            ].map((item, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    display: 'inline-block',
                    width: '12px',
                    height: '12px',
                    borderRadius: '4px',
                    background: item.color,
                  }}
                />
                <span style={{ fontSize: '10px', fontWeight: 700, color: textSecondary }}>
                  {item.label}
                </span>
              </div>
            ))}

            {/* Striped H legend entry */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  display: 'inline-block',
                  width: '12px',
                  height: '12px',
                  borderRadius: '4px',
                  background: `repeating-linear-gradient(
                    45deg,
                    #16A34A55 0px,
                    #16A34A55 3px,
                    transparent 3px,
                    transparent 6px
                  ), #8B5CF618`,
                  border: '1px solid #16A34A80',
                }}
              />
              <span style={{ fontSize: '10px', fontWeight: 700, color: textSecondary }}>
                H (striped) - Worked on holiday
              </span>
            </div>

            {/* Striped WO legend entry */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  display: 'inline-block',
                  width: '12px',
                  height: '12px',
                  borderRadius: '4px',
                  background: `repeating-linear-gradient(
                    45deg,
                    #16A34A55 0px,
                    #16A34A55 3px,
                    transparent 3px,
                    transparent 6px
                  ), #F59E0B18`,
                  border: '1px solid #16A34A80',
                }}
              />
              <span style={{ fontSize: '10px', fontWeight: 700, color: textSecondary }}>
                WO (striped) - Worked on weekly off
              </span>
            </div>
          </div>
        </div>
      )}

      {/* CHART VIEW */}
      {view === 'chart' && (
        <div style={{ padding: '0 16px 16px' }}>
          {/* Bar Chart */}
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusLg,
              padding: '20px',
              border: `1px solid ${border}`,
              boxShadow: cardShadow,
              marginBottom: '12px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px',
              }}
            >
              <h4
                style={{
                  fontSize: '14px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                Monthly Summary
              </h4>
              <span style={{ fontSize: '11px', color: textMuted, fontWeight: 600 }}>
                {getMonthName(month)} {year}
              </span>
            </div>

            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={barChartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 20 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  stroke={textMuted}
                  fontSize={9}
                  axisLine={{
                    stroke: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
                  }}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  stroke={textMuted}
                  fontSize={10}
                  axisLine={{
                    stroke: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
                  }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: cardBg,
                    border: `1px solid ${border}`,
                    borderRadius: '10px',
                    color: textPrimary,
                    fontSize: '12px',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.15)',
                  }}
                  formatter={(value) => [`${value} days`, 'Count']}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={32}>
                  {barChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Pie Chart — CLICKABLE */}
          {pieChartData.length > 0 && (
            <div
              style={{
                background: cardBg,
                borderRadius: THEME.radiusLg,
                padding: '20px',
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '16px',
                }}
              >
                <h4
                  style={{
                    fontSize: '14px',
                    fontWeight: 800,
                    color: textPrimary,
                    margin: 0,
                  }}
                >
                  Distribution
                </h4>
                <span style={{ fontSize: '11px', color: textMuted, fontWeight: 600 }}>
                  Total: {stats.total}
                </span>
              </div>

              <div
                style={{
                  padding: '8px 12px',
                  background: dark ? 'rgba(22, 163, 74, 0.14)' : '#DCFCE7',
                  borderRadius: '10px',
                  border: '1px solid rgba(22, 163, 74, 0.3)',
                  marginBottom: '12px',
                  textAlign: 'center',
                }}
              >
                <span
                  style={{
                    fontSize: '11px',
                    color: dark ? '#4ADE80' : '#15803D',
                    fontWeight: 700,
                  }}
                >
                  👆 Tap any slice to see the dates
                </span>
              </div>

              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={pieChartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                    label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                    fontSize={11}
                    fontWeight={700}
                    onClick={handleSliceClick}
                    style={{ cursor: 'pointer' }}
                  >
                    {pieChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '10px',
                      color: textPrimary,
                      fontSize: '12px',
                    }}
                    formatter={(value, name) => [`${value} days`, name]}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: '11px',
                      paddingTop: '8px',
                      color: textMuted,
                    }}
                    iconType="circle"
                    iconSize={8}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          {pieChartData.length === 0 && (
            <div
              style={{
                background: cardBg,
                borderRadius: THEME.radiusLg,
                padding: '40px 20px',
                border: `1px solid ${border}`,
                textAlign: 'center',
                color: textSecondary,
                boxShadow: cardShadow,
              }}
            >
              <span style={{ fontSize: '32px' }}>📊</span>
              <p style={{ marginTop: '8px', fontSize: '13px', fontWeight: 700 }}>
                No data available for charts
              </p>
            </div>
          )}
        </div>
      )}

      {/* SLICE DETAIL MODAL */}
      {sliceModal.open && (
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
            zIndex: 1000,
          }}
          onClick={() =>
            setSliceModal({
              open: false,
              statusKey: null,
              statusCode: null,
              statusLabel: '',
              statusColor: '#000',
            })
          }
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
              maxHeight: '80vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: '16px',
                paddingBottom: '12px',
                borderBottom: `1px solid ${border}`,
              }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '4px',
                  }}
                >
                  <span
                    style={{
                      display: 'inline-block',
                      width: '12px',
                      height: '12px',
                      borderRadius: '4px',
                      background: sliceModal.statusColor,
                    }}
                  />
                  <div
                    style={{
                      fontSize: '17px',
                      fontWeight: 800,
                      color: textPrimary,
                    }}
                  >
                    {sliceModal.statusLabel}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: textSecondary,
                    fontWeight: 500,
                  }}
                >
                  {getMonthName(month)} {year} · {sliceDetails.length}{' '}
                  {sliceDetails.length === 1 ? 'day' : 'days'}
                </div>
              </div>
              <button
                onClick={() =>
                  setSliceModal({
                    open: false,
                    statusKey: null,
                    statusCode: null,
                    statusLabel: '',
                    statusColor: '#000',
                  })
                }
                style={{
                  fontSize: '22px',
                  color: textMuted,
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                  padding: '4px',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            {sliceDetails.length === 0 ? (
              <div
                style={{
                  padding: '32px 16px',
                  textAlign: 'center',
                  color: textSecondary,
                }}
              >
                <div style={{ fontSize: '32px', marginBottom: '8px' }}>📅</div>
                <p style={{ fontSize: '13px', fontWeight: 600, margin: 0 }}>
                  No dates available
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {sliceDetails.map((item, idx) => {
                  const isForgot = sliceModal.statusKey === 'forgotten';

                  return (
                    <div
                      key={idx}
                      style={{
                        padding: '12px 14px',
                        background: surfaceBg,
                        borderRadius: THEME.radiusMd,
                        border: `1px solid ${border}`,
                      }}
                    >
                      {!isForgot ? (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              flex: 1,
                              minWidth: 0,
                            }}
                          >
                            <div
                              style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '10px',
                                background: sliceModal.statusColor + '18',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '14px',
                                flexShrink: 0,
                              }}
                            >
                              📅
                            </div>
                            <div
                              style={{
                                fontSize: '13px',
                                fontWeight: 800,
                                color: textPrimary,
                              }}
                            >
                              {formatDate(item.date)}
                            </div>
                          </div>
                          <span
                            style={{
                              padding: '4px 12px',
                              borderRadius: '12px',
                              fontSize: '10px',
                              fontWeight: 800,
                              backgroundColor: sliceModal.statusColor + '18',
                              color: sliceModal.statusColor,
                              border: `1px solid ${sliceModal.statusColor}30`,
                              flexShrink: 0,
                            }}
                          >
                            {sliceModal.statusCode}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginBottom: '10px',
                              gap: '10px',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                flex: 1,
                                minWidth: 0,
                              }}
                            >
                              <div
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '10px',
                                  background: THEME.orange + '18',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: '14px',
                                  flexShrink: 0,
                                }}
                              >
                                ⚠️
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div
                                  style={{
                                    fontSize: '9px',
                                    fontWeight: 700,
                                    color: textMuted,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px',
                                    marginBottom: '2px',
                                  }}
                                >
                                  Forgot on
                                </div>
                                <div
                                  style={{
                                    fontSize: '13px',
                                    fontWeight: 800,
                                    color: textPrimary,
                                  }}
                                >
                                  {formatDate(item.forgotDate)}
                                </div>
                              </div>
                            </div>
                            <span
                              style={{
                                padding: '4px 12px',
                                borderRadius: '12px',
                                fontSize: '10px',
                                fontWeight: 800,
                                backgroundColor: THEME.orange + '18',
                                color: THEME.orange,
                                border: `1px solid ${THEME.orange}30`,
                                flexShrink: 0,
                              }}
                            >
                              F
                            </span>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '10px',
                              padding: '8px 10px',
                              background: item.resolved
                                ? 'rgba(22, 163, 74, 0.1)'
                                : 'rgba(239, 68, 68, 0.1)',
                              borderRadius: '10px',
                              border: `1px solid ${
                                item.resolved
                                  ? 'rgba(22, 163, 74, 0.25)'
                                  : 'rgba(239, 68, 68, 0.25)'
                              }`,
                            }}
                          >
                            <span
                              style={{
                                fontSize: '14px',
                                flexShrink: 0,
                              }}
                            >
                              {item.resolved ? '✅' : '⏳'}
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              {item.resolved ? (
                                <>
                                  <div
                                    style={{
                                      fontSize: '9px',
                                      fontWeight: 700,
                                      color: textMuted,
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.5px',
                                      marginBottom: '2px',
                                    }}
                                  >
                                    Resolved on
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '12px',
                                      fontWeight: 800,
                                      color: dark ? '#4ADE80' : '#15803D',
                                    }}
                                  >
                                    {formatDate(item.resolvedDate)}
                                    {item.resolvedStatus && (
                                      <span
                                        style={{
                                          marginLeft: '6px',
                                          padding: '2px 8px',
                                          borderRadius: '8px',
                                          background: (statusColors[item.resolvedStatus] || '#16A34A') + '20',
                                          color: statusColors[item.resolvedStatus] || '#16A34A',
                                          fontSize: '10px',
                                          fontWeight: 800,
                                          border: `1px solid ${
                                            (statusColors[item.resolvedStatus] || '#16A34A') + '30'
                                          }`,
                                        }}
                                      >
                                        {statusFullNames[item.resolvedStatus] || item.resolvedStatus}
                                      </span>
                                    )}
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div
                                    style={{
                                      fontSize: '9px',
                                      fontWeight: 700,
                                      color: textMuted,
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.5px',
                                      marginBottom: '2px',
                                    }}
                                  >
                                    Status
                                  </div>
                                  <div
                                    style={{
                                      fontSize: '12px',
                                      fontWeight: 800,
                                      color: THEME.red,
                                    }}
                                  >
                                    Not resolved yet
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <button
              onClick={() =>
                setSliceModal({
                  open: false,
                  statusKey: null,
                  statusCode: null,
                  statusLabel: '',
                  statusColor: '#000',
                })
              }
              style={{
                width: '100%',
                padding: '13px',
                marginTop: '16px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '14px',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
                fontFamily: THEME.font,
                letterSpacing: '0.3px',
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default Report;