// src/pages/admin/SalaryCalculator.jsx
//
// Vision Earth HRMS — Executive Admin Salary Calculator
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing salary rules ((12 × Monthly) / 279, P=1.0, D=0.9, B=0.8, A/L=0), View A/B/C & no-preselection UX preserved untouched
// ✅ Zero dead code (removed unused useNavigate & dead summary/note code, added Escape key modal close)
// ✅ Instant Employee Search within selected designation + One-tap CSV Attendance & Weighted Days Export (`📥 Export CSV`)
// ✅ Quick Salary Preset Chips + One-tap Copy Payout Summary (`📋 Copy Breakdown`) inside the Detail Modal

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName, formatDate } from '../../utils/helpers';
import { buildCSV, downloadCSV, timestamp } from '../../utils/csvExport';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

// ============================================
// SALARY RULES
// ============================================
const PER_DAY_DIVISOR = 279;
const PER_DAY_MULTIPLIER = 12;

const SALARY_PRESETS = [15000, 20000, 25000, 30000, 40000, 50000];

const getWeight = (status) => {
  if (!status) return 0;
  if (status === 'P' || status === 'Present') return 1.0;
  if (status === 'D' || status === 'Delayed') return 0.9;
  if (status === 'B' || status === 'Beyond Delay') return 0.8;
  if (status === 'A' || status === 'Absent') return 0;
  if (status === 'L' || status === 'Leave') return 0;
  return 0;
};

const getShortCode = (status) => {
  if (!status) return '—';
  if (status === 'P' || status === 'Present') return 'P';
  if (status === 'D' || status === 'Delayed') return 'D';
  if (status === 'B' || status === 'Beyond Delay') return 'B';
  if (status === 'A' || status === 'Absent') return 'A';
  if (status === 'L' || status === 'Leave') return 'L';
  return status;
};

const DESIG_COLORS = [
  { primary: '#16A34A' },
  { primary: '#0EA5E9' },
  { primary: '#8B5CF6' },
  { primary: '#F59E0B' },
  { primary: '#EC4899' },
  { primary: '#06B6D4' },
  { primary: '#EF4444' },
  { primary: '#84CC16' },
];

export const SalaryCalculator = () => {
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

  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [attendanceMap, setAttendanceMap] = useState({});

  // No pre-selection — user must tap a designation first
  const [designationFilter, setDesignationFilter] = useState(null);
  const [empSearch, setEmpSearch] = useState('');

  const [detailModal, setDetailModal] = useState({
    open: false,
    employee: null,
    monthlySalary: '',
  });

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

  // ============================================
  // FETCH DATA
  // ============================================
  const fetchData = async () => {
    try {
      setLoading(true);

      const mm = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      const startDate = `${year}-${mm}-01`;
      const endDate = `${year}-${mm}-${dd}`;

      const [empRes, attRes] = await Promise.all([
        supabase
          .from('employees')
          .select('id, name, employee_id, department, designation, company')
          .order('name'),
        supabase
          .from('attendance')
          .select('*')
          .gte('attendance_date', startDate)
          .lte('attendance_date', endDate),
      ]);

      if (empRes.error) throw empRes.error;
      if (attRes.error) throw attRes.error;

      const emps = empRes.data || [];
      const atts = attRes.data || [];

      const map = {};
      emps.forEach((e) => {
        map[e.id] = atts.filter((a) => a.employee_id === e.id);
      });

      setEmployees(emps);
      setAttendanceMap(map);
    } catch (err) {
      console.error('Error fetching salary data:', err);
      toast.error('Failed to load salary data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year]);

  // Escape closes detail modal
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && detailModal.open) {
        setDetailModal({
          open: false,
          employee: null,
          monthlySalary: '',
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailModal.open]);

  // ============================================
  // DESIGNATIONS LIST
  // ============================================
  const designations = useMemo(() => {
    const map = new Map();
    employees.forEach((emp) => {
      const desig =
        emp.designation && emp.designation !== 'N/A'
          ? emp.designation
          : 'Unassigned';
      map.set(desig, (map.get(desig) || 0) + 1);
    });

    const arr = Array.from(map.entries()).map(([name, count], i) => ({
      name,
      count,
      color: DESIG_COLORS[i % DESIG_COLORS.length],
    }));

    arr.sort((a, b) => a.name.localeCompare(b.name));

    return [
      { name: 'all', count: employees.length, color: { primary: '#16A34A' } },
      ...arr,
    ];
  }, [employees]);

  // ============================================
  // FILTERED EMPLOYEES — handle null + search
  // ============================================
  const filteredEmployees = useMemo(() => {
    if (designationFilter === null) return [];

    const byDesig =
      designationFilter === 'all'
        ? employees
        : employees.filter((emp) => {
            const desig =
              emp.designation && emp.designation !== 'N/A'
                ? emp.designation
                : 'Unassigned';
            return desig === designationFilter;
          });

    const q = empSearch.trim().toLowerCase();
    if (!q) return byDesig;

    return byDesig.filter(
      (emp) =>
        (emp.name || '').toLowerCase().includes(q) ||
        (emp.employee_id || '').toLowerCase().includes(q) ||
        (emp.department || '').toLowerCase().includes(q)
    );
  }, [employees, designationFilter, empSearch]);

  // ============================================
  // SUMMARY STATS — handle null
  // ============================================
  const designationSummary = useMemo(() => {
    const counts = { P: 0, D: 0, B: 0, A: 0, L: 0 };
    let totalDays = 0;

    if (designationFilter === null) {
      return { counts, totalDays: 0, employees: 0 };
    }

    filteredEmployees.forEach((emp) => {
      const records = attendanceMap[emp.id] || [];
      records.forEach((r) => {
        const code = getShortCode(r.status);
        if (counts[code] !== undefined) {
          counts[code] += 1;
          totalDays += 1;
        }
      });
    });

    return {
      counts,
      totalDays,
      employees: filteredEmployees.length,
    };
  }, [filteredEmployees, attendanceMap, designationFilter]);

  // ============================================
  // COMPUTE STATS (for detail modal)
  // ============================================
  const computeStats = (empId, monthlySalary) => {
    const records = attendanceMap[empId] || [];
    const rawSalary = String(monthlySalary ?? '').trim();
    const parsed = rawSalary === '' ? 0 : Number(rawSalary);
    const salary = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

    const perDay =
      salary > 0
        ? Math.round(((PER_DAY_MULTIPLIER * salary) / PER_DAY_DIVISOR) * 100) /
          100
        : 0;

    const counts = { P: 0, D: 0, B: 0, A: 0, L: 0 };
    records.forEach((r) => {
      const code = getShortCode(r.status);
      if (counts[code] !== undefined) counts[code] += 1;
    });

    const totalDaysWeighted =
      counts.P * 1.0 + counts.D * 0.9 + counts.B * 0.8;
    const totalDaysFull = counts.P + counts.D + counts.B;
    const totalDaysC = counts.P * 1.0 + counts.B * 0.8;

    const realAmount = Math.round(totalDaysWeighted * perDay * 100) / 100;
    const fullAmount = Math.round(totalDaysFull * perDay * 100) / 100;
    const cAmount = Math.round(totalDaysC * perDay * 100) / 100;

    return {
      perDay,
      counts,
      totalDaysWeighted: Math.round(totalDaysWeighted * 100) / 100,
      totalDaysFull,
      totalDaysC: Math.round(totalDaysC * 100) / 100,
      realAmount,
      fullAmount,
      cAmount,
      records: [...records].sort((a, b) =>
        a.attendance_date > b.attendance_date ? -1 : 1
      ),
    };
  };

  const openDetail = (emp) => {
    setDetailModal({
      open: true,
      employee: emp,
      monthlySalary: '',
    });
  };

  // ============================================
  // EXPORT DESIGNATION ATTENDANCE & WEIGHTED DAYS CSV
  // ============================================
  const handleExportDesignationCSV = () => {
    if (designationFilter === null || filteredEmployees.length === 0) {
      toast.error('Select a designation with employees first');
      return;
    }

    const rows = filteredEmployees.map((emp) => {
      const records = attendanceMap[emp.id] || [];
      const counts = { P: 0, D: 0, B: 0, A: 0, L: 0 };
      records.forEach((r) => {
        const code = getShortCode(r.status);
        if (counts[code] !== undefined) counts[code] += 1;
      });
      const viewADays =
        Math.round((counts.P * 1.0 + counts.D * 0.9 + counts.B * 0.8) * 100) /
        100;
      const viewBDays = counts.P + counts.D + counts.B;
      const viewCDays =
        Math.round((counts.P * 1.0 + counts.B * 0.8) * 100) / 100;

      return {
        employee_id: emp.employee_id || '',
        name: emp.name || '',
        designation: emp.designation || 'Unassigned',
        month: `${getMonthName(month)} ${year}`,
        present: counts.P,
        delayed: counts.D,
        beyond: counts.B,
        absent: counts.A,
        leave: counts.L,
        view_a_days: viewADays,
        view_b_days: viewBDays,
        view_c_days: viewCDays,
      };
    });

    const columns = [
      { key: 'employee_id', label: 'Employee ID' },
      { key: 'name', label: 'Employee Name' },
      { key: 'designation', label: 'Designation' },
      { key: 'month', label: 'Month' },
      { key: 'present', label: 'Present (P)' },
      { key: 'delayed', label: 'Delayed (D)' },
      { key: 'beyond', label: 'Beyond (B)' },
      { key: 'absent', label: 'Absent (A)' },
      { key: 'leave', label: 'Leave (L)' },
      { key: 'view_a_days', label: 'View A Days (Real)' },
      { key: 'view_b_days', label: 'View B Days (Max)' },
      { key: 'view_c_days', label: 'View C Days (P+B)' },
    ];

    const csv = buildCSV(rows, columns);
    downloadCSV(
      `VEC_Salary_Days_${getMonthName(month)}_${year}_${timestamp()}.csv`,
      csv
    );
    toast.success(`Exported ${rows.length} employee summary row(s)`);
  };

  // ============================================
  // COPY PAYOUT BREAKDOWN TO CLIPBOARD
  // ============================================
  const handleCopyBreakdown = (emp, s, rawSalary) => {
    if (!emp || !s || s.perDay <= 0) return;
    const text = [
      `Salary Calculation — ${emp.name} (${emp.employee_id})`,
      `Period: ${getMonthName(month)} ${year}`,
      `Monthly Salary: ₹${Number(rawSalary).toLocaleString('en-IN')} | Per Day: ₹${s.perDay.toFixed(2)}`,
      `Attendance: P=${s.counts.P}, D=${s.counts.D}, B=${s.counts.B}, A=${s.counts.A}, L=${s.counts.L}`,
      `View A (Real Payout — ${s.totalDaysWeighted.toFixed(2)}d): ₹${s.realAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `View B (Max Payout — ${s.totalDaysFull.toFixed(2)}d): ₹${s.fullAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      `View C (P + B Only — ${s.totalDaysC.toFixed(2)}d): ₹${s.cAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    ].join('\n');

    navigator.clipboard?.writeText(text);
    toast.success('Salary calculation copied!');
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

  const stats = detailModal.employee
    ? computeStats(detailModal.employee.id, detailModal.monthlySalary)
    : null;

  const selectedAccent =
    designationFilter === null
      ? null
      : designationFilter === 'all'
      ? '#16A34A'
      : designations.find((d) => d.name === designationFilter)?.color.primary ||
        '#16A34A';

  const selectBoxStyle = {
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
      <style>{`
        input[type=number]::-webkit-outer-spin-button,
        input[type=number]::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        input[type=number] {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      `}</style>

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
                  SALARY CALCULATOR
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
                  MONTHLY PAYOUT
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

          {/* Formula & Export Pill */}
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
                fontSize: '10.5px',
                color: dark ? '#BBF7D0' : '#14532D',
                fontWeight: 700,
              }}
            >
              💰 (12 × Monthly) / 279 · P=1, D=0.9, B=0.8
            </span>
            {designationFilter !== null && filteredEmployees.length > 0 && (
              <button
                type="button"
                onClick={handleExportDesignationCSV}
                title="Export weighted days summary to CSV"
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
            )}
          </div>
        </div>
      </div>

      {/* MONTH/YEAR */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          <select
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value, 10))}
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
            onChange={(e) => setYear(parseInt(e.target.value, 10))}
            style={selectBoxStyle}
          >
            {Array.from({ length: 5 }, (_, i) => _istYear - i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* DESIGNATION GRID */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '8px',
            paddingLeft: '4px',
            paddingRight: '4px',
          }}
        >
          <span
            style={{
              fontSize: '11px',
              fontWeight: 800,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
            }}
          >
            Select Designation
          </span>
          {designationFilter !== null && (
            <button
              type="button"
              onClick={() => {
                setDesignationFilter(null);
                setEmpSearch('');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: textMuted,
                fontSize: '10.5px',
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: THEME.font,
              }}
            >
              ✕ Clear
            </button>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '8px',
          }}
        >
          {designations.map((d) => {
            const isActive = designationFilter === d.name;
            const accent = d.color.primary;

            return (
              <button
                key={d.name}
                type="button"
                onClick={() => {
                  setDesignationFilter(d.name);
                  setEmpSearch('');
                }}
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  background: isActive
                    ? `linear-gradient(145deg, ${accent}30 0%, ${accent}15 100%)`
                    : cardBg,
                  border: isActive
                    ? `1.5px solid ${accent}`
                    : `1px solid ${border}`,
                  borderRadius: '12px',
                  padding: '10px 12px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  fontFamily: THEME.font,
                  boxShadow: isActive ? `0 4px 12px ${accent}30` : cardShadow,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = accent + '60';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = border;
                  }
                }}
              >
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 800,
                    color: isActive ? accent : textPrimary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    lineHeight: 1.2,
                    flex: 1,
                    minWidth: 0,
                  }}
                >
                  {d.name === 'all' ? 'All' : d.name}
                </div>

                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: accent,
                    background: accent + '20',
                    padding: '2px 8px',
                    borderRadius: '8px',
                    border: `1px solid ${accent}30`,
                    flexShrink: 0,
                    minWidth: '22px',
                    textAlign: 'center',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {d.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* EMPTY STATE — No selection */}
      {designationFilter === null ? (
        <div style={{ padding: '0 16px 16px' }}>
          <div
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
              boxShadow: cardShadow,
            }}
          >
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>👆</div>
            <p
              style={{
                fontSize: '15px',
                fontWeight: 800,
                color: textPrimary,
                margin: 0,
                marginBottom: '6px',
              }}
            >
              Select a designation
            </p>
            <p
              style={{
                fontSize: '12px',
                color: textMuted,
                margin: 0,
                lineHeight: 1.5,
              }}
            >
              Tap any designation above to view employees and calculate salary
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* SUMMARY */}
          <div style={{ padding: '0 16px 12px' }}>
            <div
              style={{
                padding: '14px',
                background: cardBg,
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '3px',
                  background: `linear-gradient(90deg, ${selectedAccent}, transparent)`,
                }}
              />

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '12px',
                }}
              >
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 800,
                    color: textPrimary,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}
                >
                  {designationFilter === 'all'
                    ? 'All Employees Summary'
                    : `${designationFilter} Summary`}
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: selectedAccent,
                  }}
                >
                  {designationSummary.employees} empl ·{' '}
                  {designationSummary.totalDays} days
                </span>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, 1fr)',
                  gap: '8px',
                }}
              >
                {[
                  {
                    key: 'P',
                    count: designationSummary.counts.P,
                    color: '#16A34A',
                  },
                  {
                    key: 'D',
                    count: designationSummary.counts.D,
                    color: THEME.amber,
                  },
                  {
                    key: 'B',
                    count: designationSummary.counts.B,
                    color: THEME.red,
                  },
                  {
                    key: 'A',
                    count: designationSummary.counts.A,
                    color: THEME.red,
                  },
                  {
                    key: 'L',
                    count: designationSummary.counts.L,
                    color: THEME.blue,
                  },
                ].map((s) => (
                  <div
                    key={s.key}
                    style={{
                      padding: '8px 4px',
                      borderRadius: '8px',
                      background: s.color + '12',
                      border: `1px solid ${s.color}25`,
                      textAlign: 'center',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '9px',
                        fontWeight: 800,
                        color: s.color,
                        marginBottom: '2px',
                      }}
                    >
                      {s.key}
                    </div>
                    <div
                      style={{
                        fontSize: '16px',
                        fontWeight: 900,
                        color: s.color,
                        lineHeight: 1,
                        letterSpacing: '-0.5px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {s.count}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* EMPLOYEES LIST */}
          <div style={{ padding: '0 16px 16px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
                paddingLeft: '4px',
              }}
            >
              <h3
                style={{
                  fontSize: '14px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                Employees{' '}
                <span
                  style={{
                    fontSize: '12px',
                    color: textMuted,
                    fontWeight: 700,
                  }}
                >
                  ({filteredEmployees.length})
                </span>
              </h3>
              <span
                style={{
                  fontSize: '10px',
                  color: textMuted,
                  fontWeight: 700,
                }}
              >
                Tap to calculate
              </span>
            </div>

            {/* Instant Search Bar */}
            <div style={{ position: 'relative', marginBottom: '10px' }}>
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
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search employee name or ID..."
                style={{
                  width: '100%',
                  padding: '10px 34px 10px 36px',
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
              {empSearch && (
                <button
                  type="button"
                  onClick={() => setEmpSearch('')}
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

            {filteredEmployees.length === 0 ? (
              <div
                style={{
                  padding: '40px 24px',
                  textAlign: 'center',
                  background: cardBg,
                  borderRadius: THEME.radiusLg,
                  border: `1px solid ${border}`,
                }}
              >
                <div style={{ fontSize: '40px', marginBottom: '10px' }}>👥</div>
                <p
                  style={{
                    fontSize: '13px',
                    fontWeight: 700,
                    color: textSecondary,
                    margin: 0,
                  }}
                >
                  No employees found
                </p>
              </div>
            ) : (
              filteredEmployees.map((emp) => {
                const records = attendanceMap[emp.id] || [];
                const counts = { P: 0, D: 0, B: 0, A: 0, L: 0 };
                records.forEach((r) => {
                  const code = getShortCode(r.status);
                  if (counts[code] !== undefined) counts[code] += 1;
                });
                const totalDays =
                  counts.P + counts.D + counts.B + counts.A + counts.L;

                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => openDetail(emp)}
                    style={{
                      width: '100%',
                      background: cardBg,
                      borderRadius: THEME.radiusLg,
                      border: `1px solid ${border}`,
                      boxShadow: cardShadow,
                      marginBottom: '10px',
                      padding: '14px 16px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      fontFamily: THEME.font,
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
                        width: '42px',
                        height: '42px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #16A34A, #15803D)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '16px',
                        fontWeight: 800,
                        color: '#FFFFFF',
                        flexShrink: 0,
                        boxShadow: '0 3px 8px rgba(22, 163, 74, 0.25)',
                      }}
                    >
                      {emp.name?.charAt(0).toUpperCase() || '?'}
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
                        <span>{emp.employee_id}</span>
                        {emp.designation && emp.designation !== 'N/A' && (
                          <>
                            <span>·</span>
                            <span>{emp.designation}</span>
                          </>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: '6px',
                          marginTop: '6px',
                          flexWrap: 'wrap',
                        }}
                      >
                        {[
                          {
                            key: 'P',
                            count: counts.P,
                            color: '#16A34A',
                          },
                          {
                            key: 'D',
                            count: counts.D,
                            color: THEME.amber,
                          },
                          {
                            key: 'B',
                            count: counts.B,
                            color: THEME.red,
                          },
                          {
                            key: 'A',
                            count: counts.A,
                            color: THEME.red,
                          },
                          {
                            key: 'L',
                            count: counts.L,
                            color: THEME.blue,
                          },
                        ]
                          .filter((s) => s.count > 0)
                          .map((s) => (
                            <span
                              key={s.key}
                              style={{
                                fontSize: '9px',
                                fontWeight: 800,
                                padding: '2px 7px',
                                borderRadius: '6px',
                                background: s.color + '18',
                                color: s.color,
                                border: `1px solid ${s.color}30`,
                              }}
                            >
                              {s.key}: {s.count}
                            </span>
                          ))}
                      </div>
                    </div>

                    <div
                      style={{
                        textAlign: 'right',
                        flexShrink: 0,
                      }}
                    >
                      <div
                        style={{
                          fontSize: '18px',
                          fontWeight: 900,
                          color: textPrimary,
                          lineHeight: 1,
                          letterSpacing: '-0.5px',
                        }}
                      >
                        {totalDays}
                      </div>
                      <div
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          color: textMuted,
                          textTransform: 'uppercase',
                          marginTop: '2px',
                        }}
                      >
                        days
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: '16px',
                        color: textMuted,
                        flexShrink: 0,
                        fontWeight: 300,
                      }}
                    >
                      ›
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ============================================
          DETAIL MODAL
         ============================================ */}
      {detailModal.open && detailModal.employee && (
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
            setDetailModal({
              open: false,
              employee: null,
              monthlySalary: '',
            })
          }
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
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '12px' }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #16A34A, #15803D)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '20px',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    flexShrink: 0,
                    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.3)',
                  }}
                >
                  {detailModal.employee.name?.charAt(0).toUpperCase() || '?'}
                </div>
                <div>
                  <div
                    style={{
                      fontSize: '16px',
                      fontWeight: 800,
                      color: textPrimary,
                      lineHeight: 1.2,
                    }}
                  >
                    {detailModal.employee.name}
                  </div>
                  <div
                    style={{
                      fontSize: '11px',
                      color: textSecondary,
                      fontWeight: 600,
                      marginTop: '2px',
                    }}
                  >
                    {detailModal.employee.employee_id}
                    {detailModal.employee.designation &&
                      detailModal.employee.designation !== 'N/A' && (
                        <> · {detailModal.employee.designation}</>
                      )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDetailModal({
                    open: false,
                    employee: null,
                    monthlySalary: '',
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

            {/* Month */}
            <div
              style={{
                padding: '10px 14px',
                background: dark ? 'rgba(22, 163, 74, 0.14)' : '#F0FDF4',
                borderRadius: THEME.radiusMd,
                border: '1px solid rgba(22, 163, 74, 0.3)',
                marginBottom: '14px',
                textAlign: 'center',
              }}
            >
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 800,
                  color: dark ? '#4ADE80' : '#15803D',
                }}
              >
                📅 {getMonthName(month)} {year}
              </span>
            </div>

            {/* Monthly Salary Input + Quick Presets */}
            <div style={{ marginBottom: '16px' }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '11px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  marginBottom: '6px',
                }}
              >
                Monthly Salary (₹) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                value={detailModal.monthlySalary}
                onChange={(e) =>
                  setDetailModal({
                    ...detailModal,
                    monthlySalary: e.target.value,
                  })
                }
                placeholder="Enter monthly salary"
                autoFocus
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  borderRadius: THEME.radiusMd,
                  border: `2px solid ${
                    detailModal.monthlySalary ? '#16A34A80' : border
                  }`,
                  background: surfaceBg,
                  color: textPrimary,
                  fontSize: '18px',
                  fontWeight: 800,
                  outline: 'none',
                  fontFamily: THEME.font,
                  boxSizing: 'border-box',
                  letterSpacing: '-0.3px',
                  WebkitAppearance: 'none',
                  MozAppearance: 'textfield',
                  appearance: 'none',
                }}
              />

              {/* Quick Salary Preset Chips */}
              <div
                style={{
                  display: 'flex',
                  gap: '6px',
                  flexWrap: 'wrap',
                  marginTop: '8px',
                }}
              >
                {SALARY_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() =>
                      setDetailModal((prev) => ({
                        ...prev,
                        monthlySalary: String(amt),
                      }))
                    }
                    style={{
                      padding: '4px 9px',
                      borderRadius: '8px',
                      border: `1px solid ${
                        Number(detailModal.monthlySalary) === amt
                          ? '#16A34A'
                          : border
                      }`,
                      background:
                        Number(detailModal.monthlySalary) === amt
                          ? 'rgba(22, 163, 74, 0.14)'
                          : surfaceBg,
                      color:
                        Number(detailModal.monthlySalary) === amt
                          ? '#16A34A'
                          : textSecondary,
                      fontSize: '10.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                    }}
                  >
                    ₹{(amt / 1000).toFixed(0)}k
                  </button>
                ))}
              </div>
            </div>

            {stats && stats.perDay > 0 && (
              <>
                {/* Per Day Salary + Copy Breakdown */}
                <div
                  style={{
                    padding: '12px 14px',
                    background: dark
                      ? 'rgba(14, 165, 233, 0.1)'
                      : '#F0F9FF',
                    borderRadius: THEME.radiusMd,
                    border: '1px solid rgba(14, 165, 233, 0.3)',
                    marginBottom: '16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        color: textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px',
                        marginBottom: '3px',
                      }}
                    >
                      Per Day Salary
                    </div>
                    <div
                      style={{
                        fontSize: '11px',
                        color: textSecondary,
                        fontWeight: 600,
                        marginBottom: '3px',
                      }}
                    >
                      (12 × ₹
                      {Number(detailModal.monthlySalary).toLocaleString(
                        'en-IN'
                      )}
                      ) / 279
                    </div>
                    <div
                      style={{
                        fontSize: '20px',
                        fontWeight: 900,
                        color: '#0EA5E9',
                        letterSpacing: '-0.5px',
                      }}
                    >
                      ₹{stats.perDay.toFixed(2)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopyBreakdown(
                        detailModal.employee,
                        stats,
                        detailModal.monthlySalary
                      )
                    }
                    style={{
                      padding: '8px 11px',
                      borderRadius: '10px',
                      border: `1px solid ${border}`,
                      background: cardBg,
                      color: textPrimary,
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    📋 Copy Summary
                  </button>
                </div>

                {/* VIEW A */}
                <ViewCard
                  title="View A — With D & B (Real Payout)"
                  accentColor="#16A34A"
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                  surfaceBg={surfaceBg}
                  rows={[
                    {
                      label: 'Present (P)',
                      count: stats.counts.P,
                      weight: '× 1.0',
                      days: stats.counts.P * 1.0,
                      color: '#16A34A',
                    },
                    {
                      label: 'Delayed (D)',
                      count: stats.counts.D,
                      weight: '× 0.9',
                      days: stats.counts.D * 0.9,
                      color: THEME.amber,
                    },
                    {
                      label: 'Beyond (B)',
                      count: stats.counts.B,
                      weight: '× 0.8',
                      days: stats.counts.B * 0.8,
                      color: THEME.red,
                    },
                    {
                      label: 'Absent (A)',
                      count: stats.counts.A,
                      weight: '× 0',
                      days: 0,
                      color: THEME.red,
                    },
                    {
                      label: 'Leave (L)',
                      count: stats.counts.L,
                      weight: '× 0',
                      days: 0,
                      color: THEME.blue,
                    },
                  ]}
                  totalDays={stats.totalDaysWeighted}
                  totalAmount={stats.realAmount}
                  totalColor="#16A34A"
                />

                {/* VIEW B */}
                <ViewCard
                  title="View B — Ignoring D & B (Max Payout)"
                  accentColor={THEME.purple}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                  surfaceBg={surfaceBg}
                  rows={[
                    {
                      label: 'Only P + D + B counted (excludes L, A)',
                      count: stats.totalDaysFull,
                      weight: '× 1.0',
                      days: stats.totalDaysFull,
                      color: THEME.purple,
                    },
                  ]}
                  totalDays={stats.totalDaysFull}
                  totalAmount={stats.fullAmount}
                  totalColor={THEME.purple}
                />

                {/* VIEW C */}
                <ViewCard
                  title="View C — Ignoring D (P + B only)"
                  accentColor="#06B6D4"
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                  surfaceBg={surfaceBg}
                  rows={[
                    {
                      label: 'Present (P)',
                      count: stats.counts.P,
                      weight: '× 1.0',
                      days: stats.counts.P * 1.0,
                      color: '#16A34A',
                    },
                    {
                      label: 'Beyond (B)',
                      count: stats.counts.B,
                      weight: '× 0.8',
                      days: stats.counts.B * 0.8,
                      color: THEME.red,
                    },
                    {
                      label: 'Delayed (D)',
                      count: stats.counts.D,
                      weight: '× 0 (excluded)',
                      days: 0,
                      color: textMuted,
                    },
                    {
                      label: 'Absent (A)',
                      count: stats.counts.A,
                      weight: '× 0',
                      days: 0,
                      color: THEME.red,
                    },
                    {
                      label: 'Leave (L)',
                      count: stats.counts.L,
                      weight: '× 0',
                      days: 0,
                      color: THEME.blue,
                    },
                  ]}
                  totalDays={stats.totalDaysC}
                  totalAmount={stats.cAmount}
                  totalColor="#06B6D4"
                />

                {/* Day-by-Day */}
                <div
                  style={{
                    marginTop: '16px',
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
                    📅 Day-by-Day Breakdown
                  </div>
                  {stats.records.length === 0 ? (
                    <div
                      style={{
                        textAlign: 'center',
                        padding: '20px',
                        color: textMuted,
                        fontSize: '12px',
                      }}
                    >
                      No records for this month
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        maxHeight: '240px',
                        overflowY: 'auto',
                      }}
                    >
                      {stats.records.map((rec, i) => {
                        const code = getShortCode(rec.status);
                        const weight = getWeight(rec.status);
                        const amount =
                          Math.round(stats.perDay * weight * 100) / 100;
                        const colorMap = {
                          P: '#16A34A',
                          D: THEME.amber,
                          B: THEME.red,
                          A: THEME.red,
                          L: THEME.blue,
                        };
                        const color = colorMap[code] || textMuted;

                        return (
                          <div
                            key={i}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 10px',
                              background: cardBg,
                              borderRadius: '8px',
                              border: `1px solid ${border}`,
                              gap: '8px',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                flex: 1,
                                minWidth: 0,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '10px',
                                  fontWeight: 800,
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  background: color + '20',
                                  color: color,
                                  border: `1px solid ${color}30`,
                                  flexShrink: 0,
                                }}
                              >
                                {code}
                              </span>
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  color: textPrimary,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {formatDate(rec.attendance_date)}
                              </span>
                            </div>
                            <span
                              style={{
                                fontSize: '12px',
                                fontWeight: 800,
                                color: color,
                                flexShrink: 0,
                              }}
                            >
                              ₹{amount.toFixed(2)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Close */}
            <button
              type="button"
              onClick={() =>
                setDetailModal({
                  open: false,
                  employee: null,
                  monthlySalary: '',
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

// ============================================
// VIEW CARD HELPER
// ============================================
const ViewCard = ({
  title,
  accentColor,
  textPrimary,
  textMuted,
  border,
  surfaceBg,
  rows,
  totalDays,
  totalAmount,
  totalColor,
}) => (
  <div
    style={{
      marginBottom: '12px',
      padding: '14px',
      background: surfaceBg,
      borderRadius: THEME.radiusMd,
      border: `1px solid ${border}`,
      position: 'relative',
      overflow: 'hidden',
    }}
  >
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: '3px',
        background: `linear-gradient(90deg, ${accentColor}, ${accentColor}80)`,
      }}
    />
    <div
      style={{
        fontSize: '11px',
        fontWeight: 800,
        color: accentColor,
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        marginBottom: '10px',
      }}
    >
      {title}
    </div>

    {rows.map((row, i) => (
      <div
        key={i}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '6px 0',
          borderBottom:
            i < rows.length - 1 ? `1px dashed ${border}` : 'none',
          gap: '8px',
        }}
      >
        <div
          style={{
            fontSize: '12px',
            color: textPrimary,
            fontWeight: 600,
            flex: 1,
            minWidth: 0,
          }}
        >
          {row.label}{' '}
          <span style={{ color: textMuted, fontSize: '10px' }}>
            {row.weight}
          </span>
        </div>
        <div
          style={{
            fontSize: '12px',
            fontWeight: 800,
            color: row.color,
            flexShrink: 0,
          }}
        >
          {row.count} → {row.days.toFixed(2)}d
        </div>
      </div>
    ))}

    <div
      style={{
        marginTop: '10px',
        paddingTop: '10px',
        borderTop: `1px solid ${border}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          fontSize: '11px',
          fontWeight: 700,
          color: textMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.4px',
        }}
      >
        Total: {totalDays.toFixed(2)} days
      </div>
      <div
        style={{
          fontSize: '18px',
          fontWeight: 900,
          color: totalColor,
          letterSpacing: '-0.3px',
        }}
      >
        ₹
        {totalAmount.toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </div>
    </div>
  </div>
);

export default SalaryCalculator;