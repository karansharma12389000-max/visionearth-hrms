// src/pages/employee/Attendance.jsx
//
// Vision Earth HRMS — Executive Attendance & Route History Page
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ 100% of existing business logic, Supabase queries, and modals preserved untouched
// ✅ Dead code removed (unused navigate, dead filterStatus, redundant state/effects)
// ✅ Manual location pings only — no auto hourly tracking
// ✅ Check-in/out cards clickable → modal with Google Maps button & 📅 Day Timeline modal

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import {
  getTodayIST,
  formatDate,
  formatTime,
  getStatusColor,
  getStatusLabel,
  getStatusIcon,
  getMonthName,
} from '../../utils/helpers';
import { getISTDateFromTimestamp } from '../../utils/timeUtils';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import LocationTimeline from '../../components/LocationTimeline';

export const Attendance = () => {
  const { theme, toggleDark } = useTheme();
  const { user } = useAuth();
  const dark = isDark(theme);

  const [attendance, setAttendance] = useState([]);
  const [checkinHistory, setCheckinHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('attendance');

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedCheckin, setSelectedCheckin] = useState(null);
  const [showDayTimeline, setShowDayTimeline] = useState(false);

  const [viewMode, setViewMode] = useState('today');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [filterDate, setFilterDate] = useState('');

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

  // ============================================
  // FETCH DATA
  // ============================================
  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', user?.id)
        .order('attendance_date', { ascending: false });

      if (error) throw error;
      setAttendance(data || []);
    } catch (err) {
      console.error('Error fetching attendance:', err);
      toast.error('Failed to load attendance');
    } finally {
      setLoading(false);
    }
  };

  const fetchCheckinHistory = async () => {
    try {
      const { data, error } = await supabase
        .from('check_in_out')
        .select('*')
        .eq('employee_id', user?.id)
        .order('check_in_time', { ascending: false });

      if (error) throw error;
      setCheckinHistory(data || []);
    } catch (err) {
      console.error('Error fetching history:', err);
    }
  };

  useEffect(() => {
    if (user?.id) {
      fetchAttendance();
      fetchCheckinHistory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Escape closes top-most open modal
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (showDayTimeline) setShowDayTimeline(false);
      else if (selectedCheckin) setSelectedCheckin(null);
      else if (showDetailModal) setShowDetailModal(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedCheckin, showDetailModal, showDayTimeline]);

  // ============================================
  // MEMOIZED FILTERED RECORDS
  // ============================================
  const { filteredAttendance, filteredCheckin } = useMemo(() => {
    let fAtt = [...attendance];
    let fCheck = [...checkinHistory];
    const today = getTodayIST();

    if (viewMode === 'today') {
      fAtt = fAtt.filter((a) => a.attendance_date === today);
      fCheck = fCheck.filter(
        (c) => c.check_in_time && getISTDateFromTimestamp(c.check_in_time) === today
      );
    } else if (viewMode === 'month') {
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      fAtt = fAtt.filter((a) => a.attendance_date?.startsWith(monthStr));
      fCheck = fCheck.filter(
        (c) =>
          c.check_in_time &&
          getISTDateFromTimestamp(c.check_in_time)?.startsWith(monthStr)
      );
    }

    if (filterDate) {
      fAtt = fAtt.filter((a) => a.attendance_date === filterDate);
      fCheck = fCheck.filter(
        (c) =>
          c.check_in_time && getISTDateFromTimestamp(c.check_in_time) === filterDate
      );
    }

    return { filteredAttendance: fAtt, filteredCheckin: fCheck };
  }, [attendance, checkinHistory, viewMode, month, year, filterDate]);

  // ============================================
  // HELPERS
  // ============================================
  const handleCardClick = (record) => {
    setSelectedRecord(record);
    setShowDetailModal(true);
  };

  const getProjects = (record) => {
    const out = [];
    for (let i = 1; i <= 6; i++) {
      if (record[`project${i}`]) {
        out.push({
          name: record[`project${i}`],
          details: record[`project${i}_details`] || '',
        });
      }
    }
    return out;
  };

  const formatTimeDisplay = (timeValue) => {
    if (!timeValue) return 'N/A';
    if (typeof timeValue === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(timeValue)) {
      return timeValue.slice(0, 5);
    }
    try {
      const d = new Date(timeValue);
      if (!isNaN(d.getTime())) return d.toTimeString().slice(0, 5);
    } catch {
      /* ignore */
    }
    return 'N/A';
  };

  const openInMaps = (q) => {
    if (!q) return;
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  // ============================================
  // STATS
  // ============================================
  const statItems = useMemo(() => {
    const total = attendance.length;
    const present = attendance.filter(
      (a) => a.status === 'P' || a.status === 'Present'
    ).length;
    const delayed = attendance.filter(
      (a) => a.status === 'D' || a.status === 'Delayed'
    ).length;
    const beyondDelay = attendance.filter(
      (a) => a.status === 'B' || a.status === 'Beyond Delay'
    ).length;
    const absent = attendance.filter(
      (a) => a.status === 'A' || a.status === 'Absent'
    ).length;
    const leave = attendance.filter(
      (a) => a.status === 'L' || a.status === 'Leave'
    ).length;

    return [
      { value: total, label: 'Total', color: dark ? '#94A3B8' : '#475569' },
      { value: present, label: 'Present', color: '#16A34A' },
      { value: delayed, label: 'Delayed', color: '#F59E0B' },
      { value: beyondDelay, label: 'Beyond', color: '#EF4444' },
      { value: absent, label: 'Absent', color: '#DC2626' },
      { value: leave, label: 'Leave', color: '#3B82F6' },
    ];
  }, [attendance, dark]);

  // ============================================
  // LOADING
  // ============================================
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
          <p
            style={{
              marginTop: '16px',
              color: textSecondary,
              fontSize: '14px',
            }}
          >
            Loading...
          </p>
        </div>
      </div>
    );
  }

  const selectBoxStyle = {
    flex: 1,
    minWidth: '90px',
    padding: '11px 38px 11px 14px',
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
                  ATTENDANCE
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
                  HISTORY & LOGS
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
              Your check-in, GPS timeline & shift records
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
              {attendance.length} Days
            </span>
          </div>
        </div>
      </div>

      {/* ==================== LOCATION TIMELINE ==================== */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 800,
            color: textMuted,
            textTransform: 'uppercase',
            letterSpacing: '0.6px',
            marginBottom: '10px',
            paddingLeft: '4px',
          }}
        >
          📍 Location Timeline
        </div>
        <LocationTimeline employeeId={user?.id} />
      </div>

      {/* ==================== CLEAN 3x2 STATS MATRIX ==================== */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '10px',
          }}
        >
          {statItems.map((stat, idx) => (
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

      {/* VIEW MODE SEGMENTS */}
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
            { key: 'today', label: 'Today' },
            { key: 'month', label: 'Month' },
            { key: 'all', label: 'All' },
          ].map((v) => {
            const active = viewMode === v.key;
            return (
              <button
                key={v.key}
                onClick={() => {
                  setViewMode(v.key);
                  setFilterDate('');
                }}
                style={{
                  flex: 1,
                  padding: '8px 6px',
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

      {/* MONTH & YEAR FILTERS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={month}
            onChange={(e) => {
              setMonth(parseInt(e.target.value, 10));
              if (viewMode !== 'month') setViewMode('month');
            }}
            style={selectBoxStyle}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {getMonthName(m)}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => {
              setYear(parseInt(e.target.value, 10));
              if (viewMode !== 'month') setViewMode('month');
            }}
            style={selectBoxStyle}
          >
            {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map(
              (y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* TABS */}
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
            { key: 'attendance', label: 'Attendance' },
            { key: 'checkinout', label: 'Check In/Out' },
          ].map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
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
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results count */}
      <div
        style={{
          padding: '0 16px 8px',
          fontSize: '11px',
          color: textMuted,
          fontWeight: 700,
        }}
      >
        {activeTab === 'attendance'
          ? filteredAttendance.length
          : filteredCheckin.length}{' '}
        records found
      </div>

      {/* LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        {activeTab === 'attendance' ? (
          filteredAttendance.length === 0 ? (
            <EmptyState
              icon="📋"
              text="No attendance records found"
              subtitle="Try adjusting your filters"
              cardBg={cardBg}
              border={border}
              textSecondary={textSecondary}
              textMuted={textMuted}
            />
          ) : (
            filteredAttendance.map((att, idx) => {
              const statusColor = getStatusColor(att.status, theme);
              const statusLabel = getStatusLabel(att.status);
              const statusIcon = getStatusIcon(att.status);

              const projects = [];
              for (let i = 1; i <= 6; i++) {
                if (att[`project${i}`]) projects.push(att[`project${i}`]);
              }

              return (
                <div
                  key={att.id ?? idx}
                  onClick={() => handleCardClick(att)}
                  style={{
                    marginBottom: '10px',
                    padding: '16px',
                    background: cardBg,
                    borderRadius: THEME.radiusLg,
                    border: `1px solid ${border}`,
                    boxShadow: cardShadow,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.borderColor = '#16A34A55';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.borderColor = border;
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      marginBottom: projects.length > 0 ? '8px' : 0,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '15px',
                          fontWeight: 800,
                          color: textPrimary,
                          letterSpacing: '-0.2px',
                        }}
                      >
                        {formatDate(att.attendance_date)}
                      </div>
                      <div
                        style={{
                          fontSize: '12px',
                          color: textSecondary,
                          marginTop: '3px',
                          fontWeight: 500,
                        }}
                      >
                        {att.reporting_location || 'N/A'}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '5px 14px',
                        borderRadius: THEME.radiusPill,
                        fontSize: '11px',
                        fontWeight: 800,
                        backgroundColor: statusColor + '18',
                        color: statusColor,
                        flexShrink: 0,
                        marginLeft: '10px',
                        letterSpacing: '0.3px',
                        border: `1px solid ${statusColor}30`,
                      }}
                    >
                      {statusIcon} {statusLabel}
                    </span>
                  </div>

                  {projects.length > 0 && (
                    <div
                      style={{
                        marginTop: '10px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                      }}
                    >
                      {projects.slice(0, 2).map((project, i) => (
                        <span
                          key={i}
                          style={{
                            fontSize: '10px',
                            background: dark
                              ? 'rgba(22, 163, 74, 0.16)'
                              : '#DCFCE7',
                            padding: '4px 10px',
                            borderRadius: '8px',
                            color: dark ? '#4ADE80' : '#15803D',
                            fontWeight: 700,
                            border: '1px solid rgba(22, 163, 74, 0.25)',
                          }}
                        >
                          {project}
                        </span>
                      ))}
                      {projects.length > 2 && (
                        <span
                          style={{
                            fontSize: '10px',
                            color: textMuted,
                            fontWeight: 600,
                            alignSelf: 'center',
                          }}
                        >
                          +{projects.length - 2} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : filteredCheckin.length === 0 ? (
          <EmptyState
            icon="📍"
            text="No check-in/out records found"
            subtitle="Check in to see your history"
            cardBg={cardBg}
            border={border}
            textSecondary={textSecondary}
            textMuted={textMuted}
          />
        ) : (
          filteredCheckin.map((item, idx) => {
            const statusColor =
              item.status === 'Checked In'
                ? '#16A34A'
                : item.status === 'Checked Out (Late)'
                ? '#F59E0B'
                : '#8B5CF6';

            const checkInDate = item.check_in_time
              ? new Date(item.check_in_time)
              : null;
            const checkOutDate = item.check_out_time
              ? new Date(item.check_out_time)
              : null;

            return (
              <div
                key={item.id ?? idx}
                onClick={() => setSelectedCheckin(item)}
                style={{
                  marginBottom: '10px',
                  padding: '16px',
                  background: cardBg,
                  borderRadius: THEME.radiusLg,
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.borderColor = '#16A34A55';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.borderColor = border;
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '12px',
                    paddingBottom: '10px',
                    borderBottom: `1px solid ${border}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 800,
                      color: textPrimary,
                    }}
                  >
                    {formatDate(checkInDate)}
                  </div>
                  <span
                    style={{
                      padding: '4px 12px',
                      borderRadius: THEME.radiusPill,
                      fontSize: '10px',
                      fontWeight: 800,
                      backgroundColor: statusColor + '18',
                      color: statusColor,
                      border: `1px solid ${statusColor}30`,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.status || 'Checked In'}
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '10px',
                    marginBottom: '10px',
                  }}
                >
                  <InfoBox
                    surfaceBg={surfaceBg}
                    border={border}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    color="#16A34A"
                    label="Check In"
                    time={formatTime(checkInDate)}
                    address={item.check_in_address}
                  />
                  <InfoBox
                    surfaceBg={surfaceBg}
                    border={border}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    color="#EF4444"
                    label="Check Out"
                    time={formatTime(checkOutDate)}
                    address={item.check_out_address}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '10px',
                    borderTop: `1px solid ${border}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: '12px',
                      color: textSecondary,
                      fontWeight: 600,
                    }}
                  >
                    Working Hours
                  </div>
                  <div
                    style={{
                      fontSize: '16px',
                      fontWeight: 800,
                      color:
                        item.working_hours > 8
                          ? '#16A34A'
                          : item.working_hours > 4
                          ? '#F59E0B'
                          : '#EF4444',
                    }}
                  >
                    {item.working_hours ? `${item.working_hours}h` : '—'}
                  </div>
                </div>

                {item.forgotten_checkout && (
                  <div
                    style={{
                      marginTop: '10px',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      background: THEME.orangeSoft,
                      color: '#B45309',
                      fontSize: '10px',
                      fontWeight: 700,
                      display: 'inline-block',
                      border: `1px solid ${THEME.orange}30`,
                    }}
                  >
                    Forgotten check-out
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ==================== ATTENDANCE DETAIL MODAL ==================== */}
      {showDetailModal && selectedRecord && (
        <ModalShell
          title="Details"
          subtitle={formatDate(selectedRecord.attendance_date)}
          onClose={() => setShowDetailModal(false)}
          cardBg={cardBg}
          textPrimary={textPrimary}
          textMuted={textMuted}
          border={border}
        >
          <div
            style={{
              background: dark ? 'rgba(22, 163, 74, 0.12)' : '#F0FDF4',
              padding: '14px',
              borderRadius: THEME.radiusMd,
              marginBottom: '14px',
              border: '1px solid rgba(22, 163, 74, 0.3)',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: '#16A34A',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '4px',
              }}
            >
              Status
            </div>
            <div
              style={{
                fontSize: '16px',
                fontWeight: 800,
                color: getStatusColor(selectedRecord.status, theme),
              }}
            >
              {getStatusIcon(selectedRecord.status)}{' '}
              {getStatusLabel(selectedRecord.status)}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <DetailBox
              surfaceBg={surfaceBg}
              label="Date"
              value={formatDate(selectedRecord.attendance_date)}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />
            <DetailBox
              surfaceBg={surfaceBg}
              label="Reporting Location"
              value={selectedRecord.reporting_location || 'N/A'}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1fr',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <DetailBox
              surfaceBg={surfaceBg}
              label="Check In"
              value={formatTimeDisplay(selectedRecord.check_in_time)}
              valueColor="#16A34A"
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />
            <DetailBox
              surfaceBg={surfaceBg}
              label="Check Out"
              value={formatTimeDisplay(selectedRecord.check_out_time)}
              valueColor="#EF4444"
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />
            <DetailBox
              surfaceBg={surfaceBg}
              label="Hours"
              value={`${selectedRecord.working_hours || 0}h`}
              valueColor="#3B82F6"
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />
          </div>

          {getProjects(selectedRecord).length > 0 && (
            <div
              style={{
                marginBottom: '14px',
                padding: '14px',
                background: surfaceBg,
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '10px',
                }}
              >
                Projects
              </div>
              {getProjects(selectedRecord).map((p, i, arr) => (
                <div
                  key={i}
                  style={{
                    padding: '10px 12px',
                    background: cardBg,
                    borderRadius: '10px',
                    marginBottom: i < arr.length - 1 ? '6px' : 0,
                    border: `1px solid ${border}`,
                  }}
                >
                  <div
                    style={{
                      fontWeight: 700,
                      color: textPrimary,
                      fontSize: '12px',
                    }}
                  >
                    {p.name}
                  </div>
                  {p.details && (
                    <div
                      style={{
                        fontSize: '11px',
                        color: textSecondary,
                        marginTop: '3px',
                      }}
                    >
                      {p.details}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {selectedRecord.remarks && (
            <div
              style={{
                marginBottom: '16px',
                padding: '12px',
                background: surfaceBg,
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '4px',
                }}
              >
                Remarks
              </div>
              <div
                style={{
                  fontSize: '12px',
                  color: textPrimary,
                  lineHeight: 1.4,
                }}
              >
                {selectedRecord.remarks}
              </div>
            </div>
          )}
        </ModalShell>
      )}

      {/* ==================== CHECK-IN/OUT DETAIL MODAL ==================== */}
      {selectedCheckin && (() => {
        const cioColor =
          selectedCheckin.status === 'Checked In'
            ? '#16A34A'
            : selectedCheckin.status === 'Checked Out (Late)'
            ? '#F59E0B'
            : '#8B5CF6';

        return (
          <ModalShell
            title="Check-In Details"
            subtitle={formatDate(
              selectedCheckin.check_in_time
                ? new Date(selectedCheckin.check_in_time)
                : null
            )}
            onClose={() => setSelectedCheckin(null)}
            cardBg={cardBg}
            textPrimary={textPrimary}
            textMuted={textMuted}
            border={border}
          >
            <div
              style={{
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
              }}
            >
              <span
                style={{
                  padding: '5px 12px',
                  borderRadius: THEME.radiusPill,
                  fontSize: '11px',
                  fontWeight: 800,
                  backgroundColor: cioColor + '18',
                  color: cioColor,
                  border: `1px solid ${cioColor}30`,
                }}
              >
                {selectedCheckin.status || 'Checked In'}
              </span>

              <button
                type="button"
                onClick={() => setShowDayTimeline(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: THEME.radiusPill,
                  border: '1px solid rgba(22, 163, 74, 0.35)',
                  background: 'rgba(22, 163, 74, 0.12)',
                  color: '#16A34A',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                <span style={{ fontSize: '13px' }}>📅</span>
                Timeline
              </button>
            </div>

            {/* CHECK IN BLOCK */}
            <LocationDetailBlock
              surfaceBg={surfaceBg}
              border={border}
              textPrimary={textPrimary}
              textSecondary={textSecondary}
              textMuted={textMuted}
              accentColor="#16A34A"
              badgeLabel="✓ Check In"
              timeStr={
                selectedCheckin.check_in_time
                  ? formatTime(new Date(selectedCheckin.check_in_time))
                  : '—'
              }
              address={selectedCheckin.check_in_address}
              gps={selectedCheckin.check_in_gps}
              onOpenMaps={() =>
                openInMaps(
                  selectedCheckin.check_in_gps || selectedCheckin.check_in_address
                )
              }
            />

            {/* CHECK OUT BLOCK */}
            <LocationDetailBlock
              surfaceBg={surfaceBg}
              border={border}
              textPrimary={textPrimary}
              textSecondary={textSecondary}
              textMuted={textMuted}
              accentColor="#EF4444"
              badgeLabel="↑ Check Out"
              timeStr={
                selectedCheckin.check_out_time
                  ? formatTime(new Date(selectedCheckin.check_out_time))
                  : '—'
              }
              address={selectedCheckin.check_out_address}
              gps={selectedCheckin.check_out_gps}
              onOpenMaps={() =>
                openInMaps(
                  selectedCheckin.check_out_gps || selectedCheckin.check_out_address
                )
              }
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                borderRadius: '12px',
                background: surfaceBg,
                border: `1px solid ${border}`,
                marginBottom: '10px',
              }}
            >
              <div
                style={{
                  fontSize: '12px',
                  color: textSecondary,
                  fontWeight: 700,
                }}
              >
                ⏱️ Working Hours
              </div>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 800,
                  color:
                    selectedCheckin.working_hours > 8
                      ? '#16A34A'
                      : selectedCheckin.working_hours > 4
                      ? '#F59E0B'
                      : '#EF4444',
                }}
              >
                {selectedCheckin.working_hours
                  ? `${selectedCheckin.working_hours}h`
                  : '—'}
              </div>
            </div>

            {selectedCheckin.forgotten_checkout && (
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '10px',
                  background: THEME.orangeSoft,
                  color: '#B45309',
                  fontSize: '11px',
                  fontWeight: 800,
                  border: `1px solid ${THEME.orange}30`,
                  marginBottom: '10px',
                }}
              >
                ⚠️ Forgotten check-out
              </div>
            )}
          </ModalShell>
        );
      })()}

      {/* ==================== DAY TIMELINE MODAL ==================== */}
      {showDayTimeline && selectedCheckin && (
        <ModalShell
          title="📅 Day Timeline"
          subtitle={formatDate(
            selectedCheckin.check_in_time
              ? new Date(selectedCheckin.check_in_time)
              : null
          )}
          onClose={() => setShowDayTimeline(false)}
          cardBg={cardBg}
          textPrimary={textPrimary}
          textMuted={textMuted}
          border={border}
          zIndex={1500}
          maxWidth="460px"
        >
          <LocationTimeline
            employeeId={user?.id}
            date={
              selectedCheckin.check_in_time
                ? new Date(selectedCheckin.check_in_time).toLocaleDateString(
                    'en-CA',
                    { timeZone: 'Asia/Kolkata' }
                  )
                : undefined
            }
            readOnly={true}
          />
          <div style={{ height: '14px' }} />
        </ModalShell>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

// ============================================
// REUSABLE SUB-COMPONENTS
// ============================================
const ModalShell = ({
  title,
  subtitle,
  onClose,
  cardBg,
  textPrimary,
  textMuted,
  border,
  zIndex = 1000,
  maxWidth = '420px',
  children,
}) => (
  <div
    onClick={onClose}
    style={{
      position: 'fixed',
      inset: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px',
      background: 'rgba(2, 6, 23, 0.72)',
      backdropFilter: 'blur(6px)',
      zIndex,
    }}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        background: cardBg,
        borderRadius: THEME.radiusXl,
        padding: '22px',
        maxWidth,
        width: '100%',
        maxHeight: '88vh',
        overflowY: 'auto',
        border: `1px solid ${border}`,
        boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
        fontFamily: THEME.font,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '10px',
          marginBottom: '16px',
          paddingBottom: '12px',
          borderBottom: `1px solid ${border}`,
        }}
      >
        <div>
          <div style={{ fontSize: '17px', fontWeight: 800, color: textPrimary }}>
            {title}
          </div>
          {subtitle && (
            <div
              style={{
                fontSize: '11px',
                color: textMuted,
                fontWeight: 600,
                marginTop: '2px',
              }}
            >
              {subtitle}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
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

      {children}

      <button
        type="button"
        onClick={onClose}
        style={{
          width: '100%',
          padding: '13px',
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
);

const LocationDetailBlock = ({
  surfaceBg,
  border,
  textPrimary,
  textSecondary,
  textMuted,
  accentColor,
  badgeLabel,
  timeStr,
  address,
  gps,
  onOpenMaps,
}) => (
  <div
    style={{
      position: 'relative',
      background: surfaceBg,
      borderRadius: '12px',
      padding: '14px',
      paddingRight: '54px',
      border: `1px solid ${border}`,
      marginBottom: '10px',
      minHeight: '92px',
    }}
  >
    <div
      style={{
        fontSize: '10px',
        fontWeight: 800,
        color: accentColor,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        marginBottom: '6px',
      }}
    >
      {badgeLabel}
    </div>
    <div
      style={{
        fontSize: '20px',
        fontWeight: 800,
        color: textPrimary,
        marginBottom: '6px',
      }}
    >
      {timeStr}
    </div>
    {address && (
      <div
        style={{
          fontSize: '11px',
          color: textSecondary,
          lineHeight: 1.5,
          fontWeight: 500,
        }}
      >
        📍 {address}
      </div>
    )}
    {gps && (
      <div
        style={{
          fontSize: '10px',
          color: textMuted,
          marginTop: '4px',
          fontWeight: 500,
          wordBreak: 'break-all',
        }}
      >
        🌐 {gps}
      </div>
    )}

    {(gps || address) && (
      <button
        type="button"
        title="Open in Google Maps"
        onClick={(e) => {
          e.stopPropagation();
          onOpenMaps();
        }}
        style={{
          position: 'absolute',
          right: '10px',
          bottom: '10px',
          width: '30px',
          height: '30px',
          borderRadius: '8px',
          border: `1px solid ${accentColor}40`,
          background: accentColor + '15',
          color: accentColor,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 20l-6-2V4l6 2 6-2 6 2v14l-6-2-6 2z" />
          <path d="M9 6v14" />
          <path d="M15 4v14" />
        </svg>
      </button>
    )}
  </div>
);

const EmptyState = ({
  icon,
  text,
  subtitle,
  cardBg,
  border,
  textSecondary,
  textMuted,
}) => (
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
      {text}
    </p>
    {subtitle && (
      <p
        style={{
          fontSize: '12px',
          color: textMuted,
          marginTop: '6px',
          marginBottom: 0,
        }}
      >
        {subtitle}
      </p>
    )}
  </div>
);

const InfoBox = ({
  surfaceBg,
  border,
  textPrimary,
  textMuted,
  color,
  label,
  time,
  address,
}) => (
  <div
    style={{
      background: surfaceBg,
      borderRadius: THEME.radiusMd,
      padding: '12px',
      border: `1px solid ${border}`,
    }}
  >
    <div
      style={{
        fontSize: '10px',
        fontWeight: 800,
        textTransform: 'uppercase',
        color,
        marginBottom: '6px',
        letterSpacing: '0.4px',
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontSize: '15px',
        fontWeight: 800,
        color: textPrimary,
        letterSpacing: '-0.2px',
      }}
    >
      {time}
    </div>
    {address && (
      <div
        style={{
          fontSize: '10px',
          color: textMuted,
          marginTop: '6px',
          lineHeight: 1.4,
          wordBreak: 'break-word',
          fontWeight: 500,
        }}
      >
        {address.slice(0, 45)}
        {address.length > 45 ? '…' : ''}
      </div>
    )}
  </div>
);

const DetailBox = ({
  surfaceBg,
  label,
  value,
  valueColor,
  textPrimary,
  textMuted,
  border,
}) => (
  <div
    style={{
      background: surfaceBg,
      padding: '10px 12px',
      borderRadius: THEME.radiusMd,
      border: `1px solid ${border}`,
    }}
  >
    <div
      style={{
        fontSize: '9px',
        fontWeight: 800,
        color: textMuted,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        marginBottom: '4px',
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontSize: '12px',
        fontWeight: 700,
        color: valueColor || textPrimary,
      }}
    >
      {value}
    </div>
  </div>
);

export default Attendance;