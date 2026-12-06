// src/pages/admin/ForgotTracker.jsx
//
// Vision Earth HRMS — Executive Admin Forgot Check-Out Tracker
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing Supabase queries, IST-anchored month bounds, ranking & warning email logic preserved untouched
// ✅ Instant Offender Search Bar + Filter Pills (All / Still Pending / Resolved / Repeat 2+)
// ✅ One-tap CSV Compliance Export + "Copy Warning Text" for WhatsApp/Teams + Live Refresh

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName, formatDate } from '../../utils/helpers';
import { buildCSV, downloadCSV, timestamp } from '../../utils/csvExport';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

export const ForgotTracker = () => {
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
  const [month, setMonth] = useState(_istMonth);
  const [year, setYear] = useState(_istYear);

  const [summary, setSummary] = useState({
    total: 0,
    uniqueEmployees: 0,
    unresolved: 0,
    resolved: 0,
  });
  const [offenders, setOffenders] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [emailModal, setEmailModal] = useState({
    open: false,
    employee: null,
  });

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

  // ============================================
  // FETCH ALL DATA
  // ============================================
  const fetchData = async () => {
    try {
      setLoading(true);

      const mm = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      const monthStartUTC = new Date(`${year}-${mm}-01T00:00:00+05:30`).toISOString();
      const monthEndUTC = new Date(`${year}-${mm}-${dd}T23:59:59.999+05:30`).toISOString();

      const { data, error } = await supabase
        .from('check_in_out')
        .select(`
          id,
          employee_id,
          check_in_time,
          check_out_time,
          forgotten_checkout,
          employees (
            id,
            name,
            employee_id,
            email,
            department,
            company
          )
        `)
        .eq('forgotten_checkout', true)
        .gte('check_in_time', monthStartUTC)
        .lte('check_in_time', monthEndUTC)
        .order('check_in_time', { ascending: false });

      if (error) throw error;

      const total = data?.length || 0;
      const uniqueEmployees = new Set(data?.map((d) => d.employee_id)).size;
      const unresolved = data?.filter((d) => !d.check_out_time).length || 0;
      const resolved = total - unresolved;

      setSummary({ total, uniqueEmployees, unresolved, resolved });

      const map = new Map();
      (data || []).forEach((row) => {
        const id = row.employee_id;
        if (!map.has(id)) {
          map.set(id, {
            employee_id: id,
            name: row.employees?.name || 'Unknown',
            code: row.employees?.employee_id || '-',
            email: row.employees?.email || null,
            department: row.employees?.department || '-',
            company: row.employees?.company || '-',
            count: 0,
            pendingCount: 0,
            resolvedCount: 0,
            records: [],
          });
        }
        const entry = map.get(id);
        entry.count += 1;
        if (row.check_out_time) {
          entry.resolvedCount += 1;
        } else {
          entry.pendingCount += 1;
        }
        entry.records.push(row);
      });

      const sorted = Array.from(map.values()).sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return (a.name || '').localeCompare(b.name || '');
      });

      setOffenders(sorted);
    } catch (err) {
      console.error('Error fetching tracker data:', err);
      toast.error('Failed to load tracker data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year]);

  // ============================================
  // FILTERED OFFENDERS LIST
  // ============================================
  const filteredOffenders = useMemo(() => {
    let base = offenders;

    if (statusFilter === 'pending') {
      base = base.filter((e) => e.pendingCount > 0);
    } else if (statusFilter === 'resolved') {
      base = base.filter((e) => e.pendingCount === 0 && e.resolvedCount > 0);
    } else if (statusFilter === 'repeat') {
      base = base.filter((e) => e.count >= 2);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;

    return base.filter(
      (e) =>
        (e.name || '').toLowerCase().includes(q) ||
        (e.code || '').toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q) ||
        (e.company || '').toLowerCase().includes(q)
    );
  }, [offenders, statusFilter, searchQuery]);

  // ============================================
  // EXPORT CSV COMPLIANCE REPORT
  // ============================================
  const handleExportCSV = () => {
    if (filteredOffenders.length === 0) {
      toast.error('No records to export');
      return;
    }

    const rows = filteredOffenders.map((emp) => ({
      employee_id: emp.code,
      employee_name: emp.name,
      department: emp.department,
      company: emp.company,
      total_forgot: emp.count,
      pending: emp.pendingCount,
      resolved: emp.resolvedCount,
      dates: emp.records
        .map((r) =>
          new Date(r.check_in_time).toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
          })
        )
        .join('; '),
    }));

    const columns = [
      { key: 'employee_id', label: 'Employee ID' },
      { key: 'employee_name', label: 'Employee Name' },
      { key: 'department', label: 'Department' },
      { key: 'company', label: 'Company' },
      { key: 'total_forgot', label: 'Total Forgot' },
      { key: 'pending', label: 'Still Pending' },
      { key: 'resolved', label: 'Resolved' },
      { key: 'dates', label: 'Forgot Dates' },
    ];

    const csv = buildCSV(rows, columns);
    downloadCSV(
      `forgot-checkout-report-${year}-${String(month).padStart(2, '0')}-${timestamp()}.csv`,
      csv
    );
    toast.success(`Exported ${rows.length} employee record(s)`);
  };

  // ============================================
  // BUILD WARNING BODY TEXT
  // ============================================
  const buildWarningBody = (emp) => {
    return `Dear ${emp.name},

This is an official warning from the Vision Earth HRMS team regarding your attendance compliance.

We have noticed that you have forgotten to check out from work on the following dates in ${getMonthName(
      month
    )} ${year}:

${emp.records
  .slice()
  .sort((a, b) => (a.check_in_time > b.check_in_time ? -1 : 1))
  .map((rec, i) => {
    const checkInDate = new Date(rec.check_in_time).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const checkOutDate = rec.check_out_time
      ? new Date(rec.check_out_time).toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : 'Not resolved';

    return `  ${i + 1}. Forgot on ${checkInDate} — ${
      rec.check_out_time ? `Resolved on ${checkOutDate}` : 'Still pending'
    }`;
  })
  .join('\n')}

Total Forgotten Check-Outs: ${emp.count}

⚠️ IMPORTANT NOTICE:
Repeated failure to check out may lead to:
- Attendance irregularities in your records
- Impact on your monthly attendance percentage
- Potential salary deductions as per company policy
- Disciplinary action after repeated violations

Please ensure you check out properly at the end of each working day using the HRMS app. If you are facing any issues with the check-out process, please contact the HR team immediately.

This warning is issued to help you correct your attendance behavior.

Regards,
HR Team
Vision Earth
People • Projects • A Greener Tomorrow`;
  };

  // ============================================
  // OPEN EMAIL MODAL
  // ============================================
  const handleSendWarning = (employee) => {
    if (!employee.email) {
      toast.error('No email address found for this employee');
      return;
    }

    const confirmed = window.confirm(
      `Send a warning email to ${employee.name} (${employee.count} forgotten check-out${employee.count === 1 ? '' : 's'})?`
    );
    if (!confirmed) return;

    setEmailModal({
      open: true,
      employee,
    });
  };

  // ============================================
  // ACTUALLY SEND EMAIL
  // ============================================
  const sendWarningEmail = () => {
    const emp = emailModal.employee;
    if (!emp || !emp.email) return;

    const subject = `⚠️ Warning: Repeated Forgotten Check-Outs — ${getMonthName(month)} ${year}`;
    const body = buildWarningBody(emp);

    const mailtoLink = `mailto:${encodeURIComponent(
      emp.email
    )}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    window.location.href = mailtoLink;
    setEmailModal({ open: false, employee: null });
  };

  const handleCopyWarningMessage = (emp) => {
    if (!emp) return;
    const text = buildWarningBody(emp);
    navigator.clipboard?.writeText(text);
    toast.success('Warning message copied — ready to paste!');
  };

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
          <p style={{ marginTop: '16px', color: textSecondary, fontSize: '14px' }}>
            Loading tracker...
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
                  FORGOT TRACKER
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
                  CHECK-OUT MONITOR
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={fetchData}
                title="Refresh tracker"
                aria-label="Refresh tracker"
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  border: `1px solid ${
                    dark ? 'rgba(74, 222, 128, 0.28)' : '#BBF7D0'
                  }`,
                  background: dark ? 'rgba(34, 197, 94, 0.14)' : '#F0FDF4',
                  color: dark ? '#4ADE80' : '#15803D',
                  fontSize: '15px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                🔄
              </button>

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

          {/* Bottom Subtitle & Export CSV Pill */}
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
              ⚠️ {getMonthName(month)} {year} · Missed check-outs
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              title="Export compliance report to CSV"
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
                cursor: 'pointer',
                fontFamily: THEME.font,
              }}
            >
              📥 Export CSV
            </button>
          </div>
        </div>
      </div>

      {/* MONTH & YEAR FILTERS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <select
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value, 10))}
            style={{
              flex: 1,
              padding: '12px 38px 12px 14px',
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
              boxSizing: 'border-box',
            }}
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
            style={{
              flex: 1,
              padding: '12px 38px 12px 14px',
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
              boxSizing: 'border-box',
            }}
          >
            {Array.from({ length: 5 }, (_, i) => _istYear - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* CLEAN 2x2 SUMMARY CARDS */}
      <div style={{ padding: '0 16px 14px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '10px',
          }}
        >
          {[
            {
              key: 'all',
              value: summary.total,
              label: 'Total Forgot',
              color: '#EF4444',
            },
            {
              key: 'repeat',
              value: summary.uniqueEmployees,
              label: 'Employees',
              color: '#F59E0B',
            },
            {
              key: 'pending',
              value: summary.unresolved,
              label: 'Still Pending',
              color: '#DC2626',
            },
            {
              key: 'resolved',
              value: summary.resolved,
              label: 'Resolved',
              color: '#16A34A',
            },
          ].map((stat) => {
            const active = statusFilter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === stat.key ? 'all' : stat.key))
                }
                style={{
                  background: cardBg,
                  borderRadius: '18px',
                  padding: '15px 14px 13px',
                  textAlign: 'left',
                  border: `1.5px solid ${active ? stat.color : border}`,
                  boxShadow: cardShadow,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                }}
              >
                <div
                  style={{
                    width: '24px',
                    height: '3.5px',
                    borderRadius: '999px',
                    background: stat.color,
                    marginBottom: '10px',
                  }}
                />
                <div
                  style={{
                    fontSize: '28px',
                    fontWeight: 900,
                    color: textPrimary,
                    lineHeight: 1,
                    marginBottom: '6px',
                    letterSpacing: '-1px',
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
                  }}
                >
                  {stat.label}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SEARCH + FILTER PILLS */}
      {offenders.length > 0 && (
        <div style={{ padding: '0 16px 12px' }}>
          <div style={{ position: 'relative', marginBottom: '8px' }}>
            <span
              style={{
                position: 'absolute',
                left: '13px',
                top: '50%',
                transform: 'translateY(-50%)',
                fontSize: '13px',
                pointerEvents: 'none',
              }}
            >
              🔍
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee name, ID, or department..."
              style={{
                width: '100%',
                padding: '11px 36px 11px 36px',
                borderRadius: '14px',
                border: `1px solid ${border}`,
                background: cardBg,
                color: textPrimary,
                fontSize: '12.5px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                boxSizing: 'border-box',
                boxShadow: cardShadow,
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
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
                  padding: '4px',
                }}
              >
                ✕
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              gap: '6px',
              overflowX: 'auto',
              paddingBottom: '4px',
            }}
          >
            {[
              { key: 'all', label: `All (${offenders.length})` },
              {
                key: 'pending',
                label: `Still Pending (${
                  offenders.filter((e) => e.pendingCount > 0).length
                })`,
              },
              {
                key: 'repeat',
                label: `Repeat 2+ (${
                  offenders.filter((e) => e.count >= 2).length
                })`,
              },
              {
                key: 'resolved',
                label: `All Resolved (${
                  offenders.filter(
                    (e) => e.pendingCount === 0 && e.resolvedCount > 0
                  ).length
                })`,
              },
            ].map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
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

      {/* OFFENDERS LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
            paddingLeft: '4px',
          }}
        >
          <h3
            style={{
              fontSize: '14px',
              fontWeight: 800,
              color: textPrimary,
              textTransform: 'uppercase',
              letterSpacing: '0.3px',
              margin: 0,
            }}
          >
            Top Offenders
          </h3>
          <span
            style={{
              fontSize: '11px',
              color: textMuted,
              fontWeight: 700,
            }}
          >
            {filteredOffenders.length} employees
          </span>
        </div>

        {filteredOffenders.length === 0 ? (
          <div
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
            }}
          >
            <div style={{ fontSize: '44px', marginBottom: '12px' }}>🎉</div>
            <p
              style={{
                fontSize: '14px',
                fontWeight: 700,
                color: textSecondary,
                margin: 0,
              }}
            >
              No forgotten check-outs found
            </p>
            <p
              style={{
                fontSize: '12px',
                color: textMuted,
                marginTop: '6px',
              }}
            >
              {offenders.length === 0
                ? 'Everyone is doing great this month!'
                : 'Try adjusting your search or filter'}
            </p>
          </div>
        ) : (
          filteredOffenders.map((emp, idx) => {
            const isExpanded = expandedId === emp.employee_id;
            const rank =
              idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;

            return (
              <div
                key={emp.employee_id}
                style={{
                  background: cardBg,
                  borderRadius: THEME.radiusLg,
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                  marginBottom: '10px',
                  overflow: 'hidden',
                }}
              >
                {/* Header — clickable */}
                <button
                  onClick={() =>
                    setExpandedId(isExpanded ? null : emp.employee_id)
                  }
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '14px 16px',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontFamily: THEME.font,
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: idx < 3 ? '20px' : '13px',
                      fontWeight: 800,
                      flexShrink: 0,
                      background:
                        idx === 0
                          ? 'linear-gradient(135deg, #FCD34D, #F59E0B)'
                          : idx === 1
                          ? 'linear-gradient(135deg, #E5E7EB, #9CA3AF)'
                          : idx === 2
                          ? 'linear-gradient(135deg, #FBBF24, #D97706)'
                          : surfaceBg,
                      color: idx < 3 ? '#FFFFFF' : textMuted,
                      border: idx < 3 ? 'none' : `1px solid ${border}`,
                    }}
                  >
                    {rank}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 800,
                        color: textPrimary,
                        marginBottom: '3px',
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
                        fontWeight: 600,
                        display: 'flex',
                        gap: '6px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>{emp.code}</span>
                      {emp.department && emp.department !== '-' && (
                        <>
                          <span>·</span>
                          <span>{emp.department}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '6px 12px',
                      borderRadius: '10px',
                      background: THEME.red + '18',
                      color: THEME.red,
                      fontWeight: 800,
                      fontSize: '13px',
                      flexShrink: 0,
                      border: `1px solid ${THEME.red}30`,
                    }}
                  >
                    {emp.count}×
                  </div>

                  <span
                    style={{
                      fontSize: '16px',
                      color: textMuted,
                      flexShrink: 0,
                      transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                    }}
                  >
                    ›
                  </span>
                </button>

                {/* Expanded details */}
                {isExpanded && (
                  <div
                    style={{
                      padding: '0 16px 16px',
                      borderTop: `1px solid ${border}`,
                    }}
                  >
                    {/* Sub-stats */}
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        marginTop: '12px',
                        marginBottom: '12px',
                      }}
                    >
                      <div
                        style={{
                          flex: 1,
                          padding: '10px',
                          borderRadius: '10px',
                          background: dark
                            ? 'rgba(245,158,11,0.1)'
                            : THEME.amberSoft,
                          border: `1px solid ${
                            dark ? 'rgba(245,158,11,0.2)' : '#FDE68A'
                          }`,
                          textAlign: 'center',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '16px',
                            fontWeight: 800,
                            color: THEME.amber,
                          }}
                        >
                          {emp.pendingCount}
                        </div>
                        <div
                          style={{
                            fontSize: '9px',
                            fontWeight: 700,
                            color: textMuted,
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                          }}
                        >
                          Pending
                        </div>
                      </div>
                      <div
                        style={{
                          flex: 1,
                          padding: '10px',
                          borderRadius: '10px',
                          background: dark
                            ? 'rgba(22, 163, 74, 0.12)'
                            : '#F0FDF4',
                          border: '1px solid rgba(22, 163, 74, 0.28)',
                          textAlign: 'center',
                        }}
                      >
                        <div
                          style={{
                            fontSize: '16px',
                            fontWeight: 800,
                            color: '#16A34A',
                          }}
                        >
                          {emp.resolvedCount}
                        </div>
                        <div
                          style={{
                            fontSize: '9px',
                            fontWeight: 700,
                            color: textMuted,
                            textTransform: 'uppercase',
                            letterSpacing: '0.5px',
                          }}
                        >
                          Resolved
                        </div>
                      </div>
                    </div>

                    {/* Action Row: Send Warning Email + Copy Warning Text */}
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        marginBottom: '12px',
                      }}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSendWarning(emp);
                        }}
                        disabled={!emp.email}
                        style={{
                          flex: 1.4,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          padding: '11px',
                          borderRadius: THEME.radiusMd,
                          border: 'none',
                          background: emp.email
                            ? 'linear-gradient(135deg, #DC2626, #EF4444)'
                            : '#64748B',
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: emp.email ? 'pointer' : 'not-allowed',
                          boxShadow: emp.email
                            ? '0 4px 14px rgba(239,68,68,0.35)'
                            : 'none',
                          fontFamily: THEME.font,
                          letterSpacing: '0.2px',
                          opacity: emp.email ? 1 : 0.6,
                        }}
                      >
                        <span>✉️</span>
                        {emp.email ? 'Warning Email' : 'No Email'}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyWarningMessage(emp);
                        }}
                        style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '5px',
                          padding: '11px',
                          borderRadius: THEME.radiusMd,
                          border: `1px solid ${border}`,
                          background: surfaceBg,
                          color: textPrimary,
                          fontWeight: 800,
                          fontSize: '12px',
                          cursor: 'pointer',
                          fontFamily: THEME.font,
                        }}
                      >
                        📋 Copy Text
                      </button>
                    </div>

                    {/* Records */}
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 800,
                        color: textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        marginBottom: '8px',
                      }}
                    >
                      All Forgot Dates
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        maxHeight: '240px',
                        overflowY: 'auto',
                      }}
                    >
                      {emp.records
                        .slice()
                        .sort((a, b) =>
                          a.check_in_time > b.check_in_time ? -1 : 1
                        )
                        .map((rec, i) => {
                          const checkInDate = new Date(
                            rec.check_in_time
                          ).toLocaleDateString('en-CA', {
                            timeZone: 'Asia/Kolkata',
                          });
                          const checkOutDate = rec.check_out_time
                            ? new Date(rec.check_out_time).toLocaleDateString(
                                'en-CA',
                                { timeZone: 'Asia/Kolkata' }
                              )
                            : null;

                          return (
                            <div
                              key={i}
                              style={{
                                padding: '10px 12px',
                                borderRadius: '10px',
                                background: surfaceBg,
                                border: `1px solid ${border}`,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  marginBottom: '4px',
                                }}
                              >
                                <div
                                  style={{
                                    fontSize: '12px',
                                    fontWeight: 800,
                                    color: textPrimary,
                                  }}
                                >
                                  ⚠️ {formatDate(checkInDate)}
                                </div>
                                <span
                                  style={{
                                    fontSize: '9px',
                                    fontWeight: 800,
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    background: rec.check_out_time
                                      ? 'rgba(22, 163, 74, 0.14)'
                                      : THEME.red + '18',
                                    color: rec.check_out_time
                                      ? '#16A34A'
                                      : THEME.red,
                                    border: `1px solid ${
                                      rec.check_out_time
                                        ? 'rgba(22, 163, 74, 0.3)'
                                        : THEME.red + '30'
                                    }`,
                                  }}
                                >
                                  {rec.check_out_time ? 'Resolved' : 'Pending'}
                                </span>
                              </div>
                              {checkOutDate && (
                                <div
                                  style={{
                                    fontSize: '11px',
                                    color: textSecondary,
                                    fontWeight: 500,
                                  }}
                                >
                                  ✅ Resolved on {formatDate(checkOutDate)}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ============================================
          EMAIL PREVIEW MODAL
         ============================================ */}
      {emailModal.open && emailModal.employee && (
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
          onClick={() => setEmailModal({ open: false, employee: null })}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
              maxHeight: '85vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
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
                    fontSize: '17px',
                    fontWeight: 800,
                    color: textPrimary,
                    marginBottom: '4px',
                  }}
                >
                  ✉️ Send Warning Email
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    color: textSecondary,
                    fontWeight: 500,
                  }}
                >
                  To: {emailModal.employee.name}
                </div>
              </div>
              <button
                onClick={() => setEmailModal({ open: false, employee: null })}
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

            {/* Recipient */}
            <div
              style={{
                padding: '12px 14px',
                background: surfaceBg,
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                marginBottom: '12px',
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '4px',
                }}
              >
                To
              </div>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: 700,
                  color: textPrimary,
                }}
              >
                {emailModal.employee.email}
              </div>
            </div>

            {/* Subject */}
            <div
              style={{
                padding: '12px 14px',
                background: surfaceBg,
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                marginBottom: '12px',
              }}
            >
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '4px',
                }}
              >
                Subject
              </div>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: textPrimary,
                }}
              >
                ⚠️ Warning: Repeated Forgotten Check-Outs — {getMonthName(month)}{' '}
                {year}
              </div>
            </div>

            {/* Info banner */}
            <div
              style={{
                padding: '12px 14px',
                background: dark
                  ? 'rgba(245,158,11,0.1)'
                  : THEME.amberSoft,
                borderRadius: THEME.radiusMd,
                border: `1px solid ${
                  dark ? 'rgba(245,158,11,0.3)' : '#FDE68A'
                }`,
                marginBottom: '16px',
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  color: dark ? '#FCD34D' : '#78350F',
                  fontWeight: 600,
                  lineHeight: 1.5,
                }}
              >
                📧 Clicking 'Open Email' will open your email app with a
                pre-written warning message. Review it and click Send.
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => setEmailModal({ open: false, employee: null })}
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
                onClick={sendWarningEmail}
                style={{
                  flex: 1,
                  padding: '13px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: 'linear-gradient(135deg, #DC2626, #EF4444)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(239,68,68,0.4)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                ✉️ Open Email
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default ForgotTracker;