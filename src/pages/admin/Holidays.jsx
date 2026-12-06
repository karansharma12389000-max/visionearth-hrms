// src/pages/admin/Holidays.jsx
//
// Vision Earth HRMS — Executive Admin Holidays & Weekly Offs Manager
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ Unified type normalization (handles 'Holiday', 'H', null, 'Weekly Off', 'WO' identically across badges, counts & filters)
// ✅ 100% of existing Supabase CRUD (fetch, add, edit, delete) & duplicate-date handling preserved untouched
// ✅ Zero dead code (removed bottom subtitle/CSV strip & unused CSV export code)
// ✅ One-Tap "Auto-Mark All Sundays" for the selected month/year (`📅 + Sundays`)
// ✅ Quick Search & Type Filter Pills (`All`, `Holidays (H)`, `Weekly Offs (WO)`)

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { formatDate, getMonthName } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

const getWeekdayShortIST = (dateStr) => {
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

// Single source of truth for classifying Weekly Off vs Holiday across badges, counts, and filters
const isWeeklyOffType = (typeVal) => {
  const normalized = String(typeVal || '')
    .trim()
    .toLowerCase();
  return normalized === 'weekly off' || normalized === 'wo';
};

export const AdminHolidays = () => {
  const { theme, toggleDark } = useTheme();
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

  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filter state — default to current IST month/year
  const [filterMonth, setFilterMonth] = useState(_istMonth);
  const [filterYear, setFilterYear] = useState(_istYear);
  const [showAll, setShowAll] = useState(false);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Add form state
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');
  const [holidayType, setHolidayType] = useState('Holiday');

  // Edit modal state
  const [editing, setEditing] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('Holiday');

  // Delete confirm state
  const [deleting, setDeleting] = useState(null);

  // Harmonized Slate/Navy & Botanical Theme Colors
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

  const fetchHolidays = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('holidays')
        .select('*')
        .order('holiday_date', { ascending: false });
      if (error) throw error;
      setHolidays(data || []);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load holidays');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHolidays();
  }, []);

  // Escape closes active modal
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || submitting) return;
      if (deleting) setDeleting(null);
      else if (editing) setEditing(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleting, editing, submitting]);

  // ============================================
  // SUMMARY COUNTS & FILTERED LIST
  // ============================================
  const basePeriodList = useMemo(() => {
    if (showAll) return holidays;
    const monthStr = `${filterYear}-${String(filterMonth).padStart(2, '0')}`;
    return holidays.filter((h) => h.holiday_date?.startsWith(monthStr));
  }, [holidays, filterMonth, filterYear, showAll]);

  const counts = useMemo(() => {
    const woCount = basePeriodList.filter((h) => isWeeklyOffType(h.type)).length;
    const hCount = basePeriodList.length - woCount;
    return {
      total: basePeriodList.length,
      holidays: hCount,
      weeklyOffs: woCount,
    };
  }, [basePeriodList]);

  const filteredHolidays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return basePeriodList.filter((h) => {
      const isWO = isWeeklyOffType(h.type);
      if (typeFilter === 'Holiday' && isWO) return false;
      if (typeFilter === 'Weekly Off' && !isWO) return false;
      if (!q) return true;
      return (
        (h.name || '').toLowerCase().includes(q) ||
        (h.holiday_date || '').includes(q)
      );
    });
  }, [basePeriodList, typeFilter, searchQuery]);

  // ============================================
  // AUTO-MARK ALL SUNDAYS FOR SELECTED MONTH
  // ============================================
  const handleAutoAddSundays = async () => {
    if (showAll) {
      toast.error('Switch off "Show All" and pick a specific Month & Year first');
      return;
    }

    const daysInMonth = new Date(filterYear, filterMonth, 0).getDate();
    const existingDates = new Set(holidays.map((h) => h.holiday_date));
    const sundaysToInsert = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${filterYear}-${String(filterMonth).padStart(
        2,
        '0'
      )}-${String(day).padStart(2, '0')}`;
      const d = new Date(`${dateStr}T12:00:00+05:30`);
      if (d.getDay() === 0 && !existingDates.has(dateStr)) {
        sundaysToInsert.push({
          holiday_date: dateStr,
          name: 'Sunday',
          type: 'Weekly Off',
        });
      }
    }

    if (sundaysToInsert.length === 0) {
      toast('All Sundays for this month are already added!', { icon: '✅' });
      return;
    }

    const confirmed = window.confirm(
      `Add ${sundaysToInsert.length} Sunday Weekly Off(s) for ${getMonthName(
        filterMonth
      )} ${filterYear}?`
    );
    if (!confirmed) return;

    try {
      setSubmitting(true);
      const { error } = await supabase
        .from('holidays')
        .insert(sundaysToInsert);
      if (error) throw error;

      toast.success(
        `✅ Added ${sundaysToInsert.length} Sunday Weekly Off(s)!`
      );
      await fetchHolidays();
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to add Sundays');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // ADD
  // ============================================
  const handleAdd = async () => {
    if (!holidayDate) {
      toast.error('Select a date');
      return;
    }
    if (!holidayName.trim()) {
      toast.error('Enter holiday name');
      return;
    }

    try {
      setSubmitting(true);
      const { error } = await supabase.from('holidays').insert({
        holiday_date: holidayDate,
        name: holidayName.trim(),
        type: holidayType,
      });

      if (error) {
        if (error.code === '23505') {
          toast.error('Holiday already exists on this date');
        } else {
          throw error;
        }
        return;
      }

      toast.success(`✅ ${holidayName} added`);
      setHolidayDate('');
      setHolidayName('');
      setHolidayType('Holiday');
      fetchHolidays();
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to add');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // EDIT
  // ============================================
  const openEdit = (holiday) => {
    setEditing(holiday);
    setEditDate(holiday.holiday_date);
    setEditName(holiday.name);
    setEditType(isWeeklyOffType(holiday.type) ? 'Weekly Off' : 'Holiday');
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    if (!editDate) {
      toast.error('Select a date');
      return;
    }
    if (!editName.trim()) {
      toast.error('Enter holiday name');
      return;
    }

    try {
      setSubmitting(true);
      const { error } = await supabase
        .from('holidays')
        .update({
          holiday_date: editDate,
          name: editName.trim(),
          type: editType,
        })
        .eq('id', editing.id);

      if (error) {
        if (error.code === '23505') {
          toast.error('Another holiday already exists on this date');
        } else {
          throw error;
        }
        return;
      }

      toast.success('✅ Holiday updated');
      setEditing(null);
      fetchHolidays();
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to update');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // DELETE
  // ============================================
  const handleDelete = async () => {
    if (!deleting) return;
    try {
      setSubmitting(true);
      const { error } = await supabase
        .from('holidays')
        .delete()
        .eq('id', deleting.id);
      if (error) throw error;
      toast.success(`${deleting.name} removed`);
      setDeleting(null);
      fetchHolidays();
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete');
    } finally {
      setSubmitting(false);
    }
  };

  const selectBoxStyle = {
    width: '100%',
    padding: '12px 38px 12px 14px',
    borderRadius: THEME.radiusMd,
    border: `1px solid ${border}`,
    background: surfaceBg,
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
            padding: '20px',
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
                  HOLIDAYS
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
                  CALENDAR & WEEKLY OFFS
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
        </div>
      </div>

      {/* ADD FORM */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            background: cardBg,
            borderRadius: THEME.radiusLg,
            padding: '16px',
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
          }}
        >
          <label
            style={{
              display: 'block',
              fontSize: '10px',
              fontWeight: 700,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '6px',
            }}
          >
            Holiday Date
          </label>
          <input
            type="date"
            value={holidayDate}
            onChange={(e) => setHolidayDate(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: surfaceBg,
              color: textPrimary,
              fontSize: '13px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
              boxSizing: 'border-box',
              marginBottom: '12px',
              colorScheme: dark ? 'dark' : 'light',
            }}
          />

          <label
            style={{
              display: 'block',
              fontSize: '10px',
              fontWeight: 700,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '6px',
            }}
          >
            Holiday Name
          </label>
          <input
            type="text"
            value={holidayName}
            onChange={(e) => setHolidayName(e.target.value)}
            placeholder="e.g. Independence Day / Sunday"
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: surfaceBg,
              color: textPrimary,
              fontSize: '13px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
              boxSizing: 'border-box',
              marginBottom: '12px',
            }}
          />

          <label
            style={{
              display: 'block',
              fontSize: '10px',
              fontWeight: 700,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '6px',
            }}
          >
            Type
          </label>
          <select
            value={holidayType}
            onChange={(e) => setHolidayType(e.target.value)}
            style={{ ...selectBoxStyle, marginBottom: '14px' }}
          >
            <option value="Holiday">Holiday (H)</option>
            <option value="Weekly Off">Weekly Off (WO)</option>
          </select>

          <button
            type="button"
            onClick={handleAdd}
            disabled={submitting}
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: THEME.radiusMd,
              border: 'none',
              background: submitting
                ? '#64748B'
                : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '14px',
              cursor: submitting ? 'not-allowed' : 'pointer',
              boxShadow: submitting
                ? 'none'
                : '0 4px 14px rgba(22, 163, 74, 0.35)',
              fontFamily: THEME.font,
              letterSpacing: '0.3px',
            }}
          >
            {submitting ? 'Adding...' : 'Add Holiday'}
          </button>
        </div>
      </div>

      {/* MONTH / YEAR FILTER + ONE-TAP AUTO-MARK SUNDAYS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '8px',
            paddingLeft: '4px',
            gap: '6px',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
            }}
          >
            Filter
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {!showAll && (
              <button
                type="button"
                onClick={handleAutoAddSundays}
                disabled={submitting}
                title="Automatically mark all Sundays in this month as Weekly Off"
                style={{
                  padding: '4px 10px',
                  borderRadius: THEME.radiusPill,
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  background: 'rgba(245, 158, 11, 0.14)',
                  color: '#D97706',
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                  letterSpacing: '0.2px',
                }}
              >
                📅 + Sundays
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              style={{
                padding: '4px 12px',
                borderRadius: THEME.radiusPill,
                border: `1px solid ${showAll ? '#16A34A' : border}`,
                background: showAll ? 'rgba(22, 163, 74, 0.14)' : 'transparent',
                color: showAll ? '#16A34A' : textSecondary,
                fontSize: '10px',
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: THEME.font,
                letterSpacing: '0.3px',
              }}
            >
              {showAll ? '✓ Showing All' : 'Show All'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
          <select
            value={filterMonth}
            disabled={showAll}
            onChange={(e) => setFilterMonth(parseInt(e.target.value, 10))}
            style={{
              ...selectBoxStyle,
              flex: 1,
              background: cardBg,
              color: showAll ? textMuted : textPrimary,
              cursor: showAll ? 'not-allowed' : 'pointer',
              opacity: showAll ? 0.5 : 1,
            }}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {getMonthName(m)}
              </option>
            ))}
          </select>

          <select
            value={filterYear}
            disabled={showAll}
            onChange={(e) => setFilterYear(parseInt(e.target.value, 10))}
            style={{
              ...selectBoxStyle,
              flex: 1,
              background: cardBg,
              color: showAll ? textMuted : textPrimary,
              cursor: showAll ? 'not-allowed' : 'pointer',
              opacity: showAll ? 0.5 : 1,
            }}
          >
            {Array.from({ length: 5 }, (_, i) => _istYear - 1 + i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Search & Type Filter Pills */}
        {basePeriodList.length > 0 && (
          <>
            <div style={{ position: 'relative', marginBottom: '8px' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="🔍 Search holiday name or date..."
                style={{
                  width: '100%',
                  padding: '10px 34px 10px 14px',
                  borderRadius: '13px',
                  border: `1px solid ${border}`,
                  background: cardBg,
                  color: textPrimary,
                  fontSize: '12.5px',
                  fontWeight: 600,
                  outline: 'none',
                  fontFamily: THEME.font,
                  boxSizing: 'border-box',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: textMuted,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { key: 'ALL', label: `All (${counts.total})`, color: '#16A34A' },
                {
                  key: 'Holiday',
                  label: `Holidays · H (${counts.holidays})`,
                  color: '#8B5CF6',
                },
                {
                  key: 'Weekly Off',
                  label: `Weekly Offs · WO (${counts.weeklyOffs})`,
                  color: '#F59E0B',
                },
              ].map((pill) => {
                const active = typeFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setTypeFilter(pill.key)}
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
                    }}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* LIST */}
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
          {showAll
            ? `All Holidays (${filteredHolidays.length}/${holidays.length})`
            : `${getMonthName(filterMonth)} ${filterYear} · ${filteredHolidays.length} record${filteredHolidays.length === 1 ? '' : 's'}`}
        </div>

        {loading ? (
          <div
            style={{
              textAlign: 'center',
              padding: '30px 0',
              color: textSecondary,
            }}
          >
            Loading...
          </div>
        ) : filteredHolidays.length === 0 ? (
          <div
            style={{
              padding: '30px 20px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
              color: textMuted,
              fontSize: '13px',
            }}
          >
            {showAll
              ? 'No holidays found'
              : `No holidays in ${getMonthName(filterMonth)} ${filterYear}`}
          </div>
        ) : (
          filteredHolidays.map((h) => {
            const weekday = getWeekdayShortIST(h.holiday_date);
            const isWO = isWeeklyOffType(h.type);
            return (
              <div
                key={h.id}
                style={{
                  background: cardBg,
                  borderRadius: THEME.radiusMd,
                  padding: '12px 14px',
                  marginBottom: '8px',
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 800,
                      color: textPrimary,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '7px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{formatDate(h.holiday_date)}</span>
                    {weekday && (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 700,
                          color: textMuted,
                        }}
                      >
                        ({weekday})
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 800,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: isWO
                          ? 'rgba(245, 158, 11, 0.16)'
                          : 'rgba(139, 92, 246, 0.16)',
                        color: isWO ? '#D97706' : '#8B5CF6',
                        border: `1px solid ${
                          isWO
                            ? 'rgba(245, 158, 11, 0.35)'
                            : 'rgba(139, 92, 246, 0.35)'
                        }`,
                      }}
                    >
                      {isWO ? 'WO' : 'H'}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: textSecondary,
                      fontWeight: 600,
                      marginTop: '3px',
                    }}
                  >
                    {h.name}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openEdit(h)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: '1px solid rgba(22, 163, 74, 0.35)',
                    background: 'rgba(22, 163, 74, 0.12)',
                    color: '#16A34A',
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => setDeleting(h)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${THEME.red}30`,
                    background: THEME.red + '12',
                    color: THEME.red,
                    fontSize: '11px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  Delete
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* EDIT MODAL */}
      {editing && (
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
          onClick={() => setEditing(null)}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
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
                  fontSize: '18px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                ✏️ Edit Holiday
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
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

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 700,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              Holiday Date
            </label>
            <input
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                boxSizing: 'border-box',
                marginBottom: '12px',
                colorScheme: dark ? 'dark' : 'light',
              }}
            />

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 700,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              Holiday Name
            </label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="e.g. Independence Day / Sunday"
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                boxSizing: 'border-box',
                marginBottom: '12px',
              }}
            />

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 700,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              Type
            </label>
            <select
              value={editType}
              onChange={(e) => setEditType(e.target.value)}
              style={{ ...selectBoxStyle, marginBottom: '16px' }}
            >
              <option value="Holiday">Holiday (H)</option>
              <option value="Weekly Off">Weekly Off (WO)</option>
            </select>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setEditing(null)}
                style={{
                  flex: 1,
                  padding: '13px',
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
                onClick={handleSaveEdit}
                disabled={submitting}
                style={{
                  flex: 1,
                  padding: '13px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: submitting
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleting && (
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
            zIndex: 1100,
          }}
          onClick={() => setDeleting(null)}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              textAlign: 'center',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              style={{
                fontSize: '48px',
                display: 'block',
                marginBottom: '12px',
              }}
            >
              ⚠️
            </span>
            <h3
              style={{
                fontSize: '18px',
                fontWeight: 800,
                color: textPrimary,
                marginBottom: '8px',
              }}
            >
              Delete {isWeeklyOffType(deleting.type) ? 'Weekly Off' : 'Holiday'}?
            </h3>
            <p
              style={{
                fontSize: '13px',
                color: textSecondary,
                marginBottom: '20px',
                lineHeight: 1.5,
              }}
            >
              Remove <strong style={{ color: textPrimary }}>{deleting.name}</strong> on{' '}
              {formatDate(deleting.holiday_date)}?
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setDeleting(null)}
                style={{
                  flex: 1,
                  padding: '12px',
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
                onClick={handleDelete}
                disabled={submitting}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: submitting
                    ? '#64748B'
                    : `linear-gradient(135deg, ${THEME.red}, #DC2626)`,
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  boxShadow: submitting
                    ? 'none'
                    : '0 4px 14px rgba(239,68,68,0.4)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {submitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default AdminHolidays;