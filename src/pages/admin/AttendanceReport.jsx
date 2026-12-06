// src/pages/admin/AttendanceReport.jsx
//
// Vision Earth HRMS — Executive Admin Attendance Report
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing attendance, working hours, leave accrual/carry-forward/comp-off & striped H/WO badge logic preserved untouched
// ✅ Dedicated Export CSV Options & Filter Modal (Report Type, Month, Year, Company, Department, Employee & Daily Columns toggle)
// ✅ Theme toggle (☀️/🌙), live refresh (🔄), one-tap Reset Filters pill & Esc-to-exit Fullscreen mode
// ✅ Zero dead code

import React, { useState, useEffect, useRef, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName } from '../../utils/helpers';
import { buildCSV, downloadCSV, timestamp } from '../../utils/csvExport';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

// ============================================
// SEARCHABLE DROPDOWN
// ============================================
const SearchableDropdown = ({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'Search...',
  dark,
  cardBg,
  surfaceBg,
  textPrimary,
  textMuted,
  border,
  icon,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options.slice(0, 100);
    return options
      .filter((o) => {
        const label = String(o.label || '').toLowerCase();
        const sub = String(o.subLabel || '').toLowerCase();
        return label.includes(q) || sub.includes(q);
      })
      .slice(0, 100);
  }, [options, search]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
        setSearch('');
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleToggle = () => {
    setOpen((v) => {
      if (!v) setSearch('');
      return !v;
    });
  };

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
    setSearch('');
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      <div
        onClick={handleToggle}
        style={{
          width: '100%',
          padding: '12px 14px',
          borderRadius: THEME.radiusMd,
          border: `1px solid ${border}`,
          background: cardBg,
          color: textPrimary,
          fontSize: '12px',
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
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          {icon && <span style={{ flexShrink: 0 }}>{icon}</span>}
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span style={{ color: textMuted, fontSize: '12px', flexShrink: 0 }}>
          {open ? '▲' : '▼'}
        </span>
      </div>

      {open && (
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
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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
            {filtered.length === 0 ? (
              <div
                style={{
                  padding: '20px',
                  textAlign: 'center',
                  color: textMuted,
                  fontSize: '12px',
                }}
              >
                No results found
              </div>
            ) : (
              filtered.map((opt, i) => {
                const isSel = opt.value === value;
                return (
                  <div
                    key={`${opt.value}-${i}`}
                    onClick={() => handleSelect(opt)}
                    style={{
                      padding: '11px 14px',
                      cursor: 'pointer',
                      borderBottom: `1px solid ${border}`,
                      background: isSel
                        ? 'rgba(22, 163, 74, 0.14)'
                        : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      if (!isSel)
                        e.currentTarget.style.background = dark
                          ? 'rgba(255,255,255,0.04)'
                          : '#F8FAFC';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSel) e.currentTarget.style.background = 'transparent';
                    }}
                  >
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
                      {opt.label}
                    </div>
                    {opt.subLabel && (
                      <div
                        style={{
                          fontSize: '10px',
                          color: textMuted,
                          fontWeight: 500,
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {opt.subLabel}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================
// LEAVE & HOLIDAY WORK HELPERS
// ============================================
const MONTHLY_LEAVE_ACCRUAL = 2.5;

const isWeeklyOffType = (typeVal) => {
  const normalized = String(typeVal || '')
    .trim()
    .toLowerCase();
  return normalized === 'weekly off' || normalized === 'wo';
};

const isWorkedRow = (att) => {
  if (!att) return false;
  const st = att.status;
  if (['P', 'Present', 'D', 'Delayed', 'B', 'Beyond Delay'].includes(st)) {
    return true;
  }
  const h = parseFloat(att.working_hours);
  return !isNaN(h) && h > 0;
};

const isSundayDateStr = (dateStr) => {
  if (!dateStr) return false;
  try {
    const d = new Date(`${dateStr}T12:00:00+05:30`);
    return !isNaN(d.getTime()) && d.getDay() === 0;
  } catch {
    return false;
  }
};

const STATUS_LABELS = {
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

// Shared builder that computes report rows for any month/year & filters
const buildEmployeeReportRows = ({
  empData,
  attData,
  forgottenData,
  ytdRows,
  holLookup,
  month,
  year,
}) => {
  const mm = String(month).padStart(2, '0');
  const daysInMonth = new Date(year, month, 0).getDate();
  const dd = String(daysInMonth).padStart(2, '0');
  const monthStartStr = `${year}-${mm}-01`;
  const monthEndStr = `${year}-${mm}-${dd}`;

  const isHolidayOrWeeklyOff = (dateStr) => {
    if (!dateStr) return false;
    if (holLookup[dateStr]) return true;
    return isSundayDateStr(dateStr);
  };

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

  const priorMonthsCount = Math.max(0, month - 1);
  const priorAccrued = priorMonthsCount * MONTHLY_LEAVE_ACCRUAL;

  return empData.map((emp) => {
    const empAttendance = attData.filter((a) => a.employee_id === emp.id) || [];
    const empForgotten = forgottenData.filter((f) => f.employee_id === emp.id);
    const empYtd = ytdRows.filter((a) => a.employee_id === emp.id) || [];

    const present = empAttendance.filter(
      (a) => a.status === 'P' || a.status === 'Present'
    ).length;
    const absent = empAttendance.filter(
      (a) => a.status === 'A' || a.status === 'Absent'
    ).length;
    const leave = empAttendance.filter(
      (a) => a.status === 'L' || a.status === 'Leave'
    ).length;
    const delayed = empAttendance.filter(
      (a) => a.status === 'D' || a.status === 'Delayed'
    ).length;
    const beyondDelay = empAttendance.filter(
      (a) => a.status === 'B' || a.status === 'Beyond Delay'
    ).length;
    const forgotten = empForgotten.length;
    const forgottenPending = empForgotten.filter((f) => !f.check_out_time).length;
    const total = empAttendance.length;

    const days = {};
    const dayHours = {};

    empAttendance.forEach((a) => {
      if (!a.attendance_date) return;
      const day = parseInt(a.attendance_date.split('-')[2], 10);
      if (!day) return;

      days[day] = a.status;

      const h = parseFloat(a.working_hours);
      if (!isNaN(h) && h > 0) {
        dayHours[day] = h;
      }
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

    const totalHours = Object.values(dayHours).reduce((s, h) => s + h, 0);

    const priorAtt = empYtd.filter(
      (a) => a.attendance_date && a.attendance_date < monthStartStr
    );
    const currentMonthAtt = empYtd.filter(
      (a) =>
        a.attendance_date &&
        a.attendance_date >= monthStartStr &&
        a.attendance_date <= monthEndStr
    );

    const priorLeaveTaken = priorAtt.filter(
      (a) => a.status === 'L' || a.status === 'Leave'
    ).length;
    const priorHolidayWorkEarned = priorAtt.filter(
      (a) => isHolidayOrWeeklyOff(a.attendance_date) && isWorkedRow(a)
    ).length;

    const carryForwardLeave =
      priorAccrued + priorHolidayWorkEarned - priorLeaveTaken;

    const monthLeaveTaken = currentMonthAtt.filter(
      (a) => a.status === 'L' || a.status === 'Leave'
    ).length;
    const monthHolidayWorkEarned = currentMonthAtt.filter(
      (a) => isHolidayOrWeeklyOff(a.attendance_date) && isWorkedRow(a)
    ).length;

    const remainingLeaveBalance =
      carryForwardLeave +
      MONTHLY_LEAVE_ACCRUAL +
      monthHolidayWorkEarned -
      monthLeaveTaken;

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
      dayHours,
      totalHours,
      carryForwardLeave,
      monthLeaveTaken,
      monthHolidayWorkEarned,
      remainingLeaveBalance,
    };
  });
};

// ============================================
// MAIN COMPONENT
// ============================================
export const AdminAttendanceReport = () => {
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

  const [loading, setLoading] = useState(true);
  const [month, setMonth] = useState(_istMonth);
  const [year, setYear] = useState(_istYear);
  const [filterDate, setFilterDate] = useState('');
  const [reportData, setReportData] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState('all');
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedCompany, setSelectedCompany] = useState('all');
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [companies, setCompanies] = useState([]);

  const [holidaysMap, setHolidaysMap] = useState({});

  const [activeTab, setActiveTab] = useState('report'); // 'report' | 'hours' | 'leave'
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Export CSV Options Modal State
  const [showExportModal, setShowExportModal] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [expType, setExpType] = useState('report'); // 'report' | 'hours' | 'leave' | 'combined'
  const [expMonth, setExpMonth] = useState(_istMonth);
  const [expYear, setExpYear] = useState(_istYear);
  const [expCompany, setExpCompany] = useState('all');
  const [expDepartment, setExpDepartment] = useState('all');
  const [expEmployee, setExpEmployee] = useState('all');
  const [expIncludeDays, setExpIncludeDays] = useState(true);

  const dateInputRef = useRef(null);

  // Harmonized Slate/Navy & Botanical Theme Colors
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
    Forgotten: 'F97316',
  };

  // ============================================
  // FETCH EMPLOYEES / DEPARTMENTS / COMPANIES
  // ============================================
  const fetchEmployeesAndDepartments = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('id, name, employee_id, department, company')
        .order('name');

      if (error) throw error;
      setEmployees(data || []);

      const uniqueDepts = [
        ...new Set(data?.map((emp) => emp.department).filter(Boolean)),
      ];
      setDepartments(uniqueDepts);

      const uniqueCompanies = [
        ...new Set(data?.map((emp) => emp.company).filter(Boolean)),
      ];
      setCompanies(uniqueCompanies);
    } catch (error) {
      console.error('Error fetching employees:', error);
      toast.error('Failed to load employees list');
    }
  };

  // ============================================
  // FETCH REPORT DATA
  // ============================================
  const fetchReportData = async () => {
    try {
      setLoading(true);

      const mm = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      const monthStartStr = `${year}-${mm}-01`;
      const monthEndStr = `${year}-${mm}-${dd}`;

      const startDate = filterDate || monthStartStr;
      const endDate = filterDate || monthEndStr;

      let empQuery = supabase
        .from('employees')
        .select('id, name, employee_id, department, company')
        .order('name');

      if (selectedDepartment !== 'all') {
        empQuery = empQuery.eq('department', selectedDepartment);
      }
      if (selectedCompany !== 'all') {
        empQuery = empQuery.eq('company', selectedCompany);
      }
      if (selectedEmployee !== 'all') {
        empQuery = empQuery.eq('id', selectedEmployee);
      }

      const monthStartUTC = new Date(`${startDate}T00:00:00+05:30`).toISOString();
      const monthEndUTC = new Date(`${endDate}T23:59:59.999+05:30`).toISOString();

      const [empRes, attRes, forgottenRes, ytdLeaveRes, holRes] = await Promise.all([
        empQuery,
        supabase
          .from('attendance')
          .select('*')
          .gte('attendance_date', startDate)
          .lte('attendance_date', endDate),
        supabase
          .from('check_in_out')
          .select('id, employee_id, check_in_time, check_out_time, forgotten_checkout')
          .eq('forgotten_checkout', true)
          .gte('check_in_time', monthStartUTC)
          .lte('check_in_time', monthEndUTC),
        supabase
          .from('attendance')
          .select('employee_id, attendance_date, status, working_hours')
          .gte('attendance_date', `${year}-01-01`)
          .lte('attendance_date', monthEndStr)
          .limit(10000),
        supabase
          .from('holidays')
          .select('holiday_date, name, type')
          .gte('holiday_date', `${year}-01-01`)
          .lte('holiday_date', `${year}-12-31`),
      ]);

      if (empRes.error) throw empRes.error;
      if (attRes.error) throw attRes.error;

      if (forgottenRes.error) {
        console.warn('Forgotten column missing:', forgottenRes.error.message);
      }

      const empData = empRes.data || [];
      const attData = attRes.data || [];
      const forgottenData = forgottenRes.data || [];
      const ytdRows = ytdLeaveRes.data || attData;

      const holLookup = {};
      (holRes.data || []).forEach((h) => {
        holLookup[h.holiday_date] = { name: h.name, type: h.type || 'Holiday' };
      });
      setHolidaysMap(holLookup);

      const report = buildEmployeeReportRows({
        empData,
        attData,
        forgottenData,
        ytdRows,
        holLookup,
        month,
        year,
      });

      setReportData(report);
    } catch (error) {
      console.error('Error fetching report data:', error);
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployeesAndDepartments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchReportData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year, filterDate, selectedEmployee, selectedDepartment, selectedCompany]);

  // ============================================
  // ESCAPE HANDLING (Fullscreen & Export Modal)
  // ============================================
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (showExportModal && !exporting) {
        setShowExportModal(false);
      } else if (isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen, showExportModal, exporting]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  // ============================================
  // AGGREGATE STATS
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
      employees: reportData.length,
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

  const hasActiveFilters =
    Boolean(filterDate) ||
    selectedCompany !== 'all' ||
    selectedDepartment !== 'all' ||
    selectedEmployee !== 'all';

  const handleResetFilters = () => {
    setFilterDate('');
    setSelectedCompany('all');
    setSelectedDepartment('all');
    setSelectedEmployee('all');
  };

  // ============================================
  // OPEN EXPORT MODAL (SYNCED WITH CURRENT PAGE FILTERS)
  // ============================================
  const openExportModal = () => {
    setExpType(activeTab);
    setExpMonth(month);
    setExpYear(year);
    setExpCompany(selectedCompany);
    setExpDepartment(selectedDepartment);
    setExpEmployee(selectedEmployee);
    setExpIncludeDays(true);
    setShowExportModal(true);
  };

  // ============================================
  // EXECUTE CUSTOM ADMIN CSV EXPORT
  // ============================================
  const handleRunCustomExport = async () => {
    try {
      setExporting(true);

      const targetDaysInMonth = new Date(expYear, expMonth, 0).getDate();
      const mm = String(expMonth).padStart(2, '0');
      const dd = String(targetDaysInMonth).padStart(2, '0');
      const monthStartStr = `${expYear}-${mm}-01`;
      const monthEndStr = `${expYear}-${mm}-${dd}`;

      let empQuery = supabase
        .from('employees')
        .select('id, name, employee_id, department, company')
        .order('name');

      if (expCompany !== 'all') {
        empQuery = empQuery.eq('company', expCompany);
      }
      if (expDepartment !== 'all') {
        empQuery = empQuery.eq('department', expDepartment);
      }
      if (expEmployee !== 'all') {
        empQuery = empQuery.eq('id', expEmployee);
      }

      const monthStartUTC = new Date(`${monthStartStr}T00:00:00+05:30`).toISOString();
      const monthEndUTC = new Date(`${monthEndStr}T23:59:59.999+05:30`).toISOString();

      const [empRes, attRes, forgottenRes, ytdLeaveRes, holRes] = await Promise.all([
        empQuery,
        supabase
          .from('attendance')
          .select('*')
          .gte('attendance_date', monthStartStr)
          .lte('attendance_date', monthEndStr),
        supabase
          .from('check_in_out')
          .select('id, employee_id, check_in_time, check_out_time, forgotten_checkout')
          .eq('forgotten_checkout', true)
          .gte('check_in_time', monthStartUTC)
          .lte('check_in_time', monthEndUTC),
        supabase
          .from('attendance')
          .select('employee_id, attendance_date, status, working_hours')
          .gte('attendance_date', `${expYear}-01-01`)
          .lte('attendance_date', monthEndStr)
          .limit(10000),
        supabase
          .from('holidays')
          .select('holiday_date, name, type')
          .gte('holiday_date', `${expYear}-01-01`)
          .lte('holiday_date', `${expYear}-12-31`),
      ]);

      if (empRes.error) throw empRes.error;
      if (attRes.error) throw attRes.error;

      const empData = empRes.data || [];
      if (empData.length === 0) {
        toast.error('No employees match the selected export filters');
        setExporting(false);
        return;
      }

      const holLookup = {};
      (holRes.data || []).forEach((h) => {
        holLookup[h.holiday_date] = { name: h.name, type: h.type || 'Holiday' };
      });

      const exportRowsData = buildEmployeeReportRows({
        empData,
        attData: attRes.data || [],
        forgottenData: forgottenRes.data || [],
        ytdRows: ytdLeaveRes.data || attRes.data || [],
        holLookup,
        month: expMonth,
        year: expYear,
      });

      const baseColumns = [
        { key: 'employee_id', label: 'Employee ID' },
        { key: 'name', label: 'Employee Name' },
        { key: 'company', label: 'Company' },
        { key: 'department', label: 'Department' },
      ];

      const dayColumns = expIncludeDays
        ? Array.from({ length: targetDaysInMonth }, (_, i) => ({
            key: `day_${i + 1}`,
            label: `${String(i + 1).padStart(2, '0')}-${mm}`,
          }))
        : [];

      let summaryColumns = [];
      if (expType === 'report') {
        summaryColumns = [
          { key: 'total', label: 'Total Marked' },
          { key: 'present', label: 'Present (P)' },
          { key: 'absent', label: 'Absent (A)' },
          { key: 'forgotten', label: 'Forgot Out (F)' },
          { key: 'delayed', label: 'Delayed (D)' },
          { key: 'beyondDelay', label: 'Beyond Delay (B)' },
          { key: 'leave', label: 'Leave (L)' },
        ];
      } else if (expType === 'hours') {
        summaryColumns = [
          { key: 'totalHours', label: 'Total Hours' },
          { key: 'present', label: 'Present Days' },
          { key: 'absent', label: 'Absent Days' },
          { key: 'avgHours', label: 'Avg Hours/Day' },
        ];
      } else if (expType === 'leave') {
        summaryColumns = [
          { key: 'cf', label: 'Carry Forward (CF)' },
          { key: 'accrued', label: 'Monthly Accrued' },
          { key: 'compOff', label: '+H/WO Worked' },
          { key: 'taken', label: 'Leaves Taken (L)' },
          { key: 'remaining', label: 'Remaining Balance' },
        ];
      } else {
        // 'combined'
        summaryColumns = [
          { key: 'total', label: 'Total Marked' },
          { key: 'present', label: 'Present (P)' },
          { key: 'absent', label: 'Absent (A)' },
          { key: 'forgotten', label: 'Forgot Out (F)' },
          { key: 'delayed', label: 'Delayed (D)' },
          { key: 'beyondDelay', label: 'Beyond Delay (B)' },
          { key: 'leave', label: 'Leave (L)' },
          { key: 'totalHours', label: 'Total Hours' },
          { key: 'avgHours', label: 'Avg Hours/Day' },
          { key: 'cf', label: 'Carry Forward' },
          { key: 'compOff', label: '+H/WO Worked' },
          { key: 'remaining', label: 'Remaining Leave' },
        ];
      }

      const finalColumns = [...baseColumns, ...summaryColumns, ...dayColumns];

      const formattedRows = exportRowsData.map((emp) => {
        const dayFields = {};
        if (expIncludeDays) {
          for (let d = 1; d <= targetDaysInMonth; d++) {
            const dateStr = `${expYear}-${mm}-${String(d).padStart(2, '0')}`;
            const hol = holLookup[dateStr];
            const isSun = isSundayDateStr(dateStr);
            const st = emp.days?.[d];
            const h = emp.dayHours?.[d];

            if (expType === 'hours') {
              if (h && h > 0) {
                dayFields[`day_${d}`] = h.toFixed(1);
              } else if (hol) {
                dayFields[`day_${d}`] = isWeeklyOffType(hol.type) ? 'WO' : 'H';
              } else {
                dayFields[`day_${d}`] = '';
              }
            } else if (expType === 'leave') {
              const worked =
                ['P', 'Present', 'D', 'Delayed', 'B', 'Beyond Delay'].includes(st) ||
                (!isNaN(parseFloat(h)) && parseFloat(h) > 0);
              if (hol || isSun) {
                const code = hol ? (isWeeklyOffType(hol.type) ? 'WO' : 'H') : 'WO';
                dayFields[`day_${d}`] = worked ? `${code}(+1)` : code;
              } else if (st === 'L' || st === 'Leave') {
                dayFields[`day_${d}`] = 'L';
              } else {
                dayFields[`day_${d}`] = '';
              }
            } else {
              // 'report' or 'combined'
              if (hol) {
                const code = isWeeklyOffType(hol.type) ? 'WO' : 'H';
                dayFields[`day_${d}`] = st ? `${code}(${STATUS_LABELS[st] || st})` : code;
              } else {
                dayFields[`day_${d}`] = st ? STATUS_LABELS[st] || st : '';
              }
            }
          }
        }

        return {
          employee_id: emp.employee_id || '',
          name: emp.name || '',
          company: emp.company || '',
          department: emp.department || '',
          total: emp.total,
          present: emp.present,
          absent: emp.absent,
          forgotten: emp.forgotten || 0,
          delayed: emp.delayed,
          beyondDelay: emp.beyondDelay,
          leave: emp.leave,
          totalHours: emp.totalHours > 0 ? emp.totalHours.toFixed(1) : '0.0',
          avgHours:
            emp.present > 0 && emp.totalHours > 0
              ? (emp.totalHours / emp.present).toFixed(1)
              : '0.0',
          cf: emp.carryForwardLeave.toFixed(1),
          accrued: MONTHLY_LEAVE_ACCRUAL.toFixed(1),
          compOff: emp.monthHolidayWorkEarned,
          taken: emp.monthLeaveTaken,
          remaining: emp.remainingLeaveBalance.toFixed(1),
          ...dayFields,
        };
      });

      const typeSlug =
        expType === 'report'
          ? 'Attendance'
          : expType === 'hours'
          ? 'WorkingHours'
          : expType === 'leave'
          ? 'LeaveBalance'
          : 'CompleteReport';

      const csv = buildCSV(formattedRows, finalColumns);
      downloadCSV(
        `VEC_${typeSlug}_${getMonthName(expMonth)}_${expYear}_${timestamp()}.csv`,
        csv
      );

      toast.success(`Downloaded ${formattedRows.length} employee record(s)!`);
      setShowExportModal(false);
    } catch (err) {
      console.error('Export CSV failed:', err);
      toast.error('Failed to generate CSV report');
    } finally {
      setExporting(false);
    }
  };

  // ============================================
  // DROPDOWN OPTIONS
  // ============================================
  const companyOptions = useMemo(
    () => [
      { value: 'all', label: 'All Companies' },
      ...companies.map((c) => ({ value: c, label: c })),
    ],
    [companies]
  );

  const departmentOptions = useMemo(
    () => [
      { value: 'all', label: 'All Depts' },
      ...departments.map((d) => ({ value: d, label: d })),
    ],
    [departments]
  );

  const employeeOptions = useMemo(() => {
    const filtered = employees.filter(
      (emp) =>
        (selectedDepartment === 'all' || emp.department === selectedDepartment) &&
        (selectedCompany === 'all' || emp.company === selectedCompany)
    );
    return [
      { value: 'all', label: 'All Employees' },
      ...filtered.map((emp) => ({
        value: emp.id,
        label: emp.name,
        subLabel: `${emp.employee_id}${
          emp.department ? ` · ${emp.department}` : ''
        }`,
      })),
    ];
  }, [employees, selectedDepartment, selectedCompany]);

  const exportEmployeeOptions = useMemo(() => {
    const filtered = employees.filter(
      (emp) =>
        (expDepartment === 'all' || emp.department === expDepartment) &&
        (expCompany === 'all' || emp.company === expCompany)
    );
    return [
      { value: 'all', label: 'All Employees' },
      ...filtered.map((emp) => ({
        value: emp.id,
        label: emp.name,
        subLabel: `${emp.employee_id}${
          emp.department ? ` · ${emp.department}` : ''
        }`,
      })),
    ];
  }, [employees, expDepartment, expCompany]);

  // ============================================
  // DATE PICKER HANDLER
  // ============================================
  const handleDateBlockClick = () => {
    if (!dateInputRef.current) return;
    try {
      if (typeof dateInputRef.current.showPicker === 'function') {
        dateInputRef.current.showPicker();
      } else {
        dateInputRef.current.focus();
        dateInputRef.current.click();
      }
    } catch {
      dateInputRef.current.focus();
    }
  };

  const handleClearDate = (e) => {
    e.stopPropagation();
    setFilterDate('');
  };

  const formatDisplayDate = (dateStr) => {
    if (!dateStr) return 'dd-mm-yyyy';
    try {
      const [y, m, d] = dateStr.split('-');
      return `${d}-${m}-${y}`;
    } catch {
      return dateStr;
    }
  };

  // ============================================
  // REPORT TAB BADGE
  // ============================================
  const getStatusBadge = (status, day) => {
    if (day) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const holidayData = holidaysMap[dateStr];

      if (holidayData) {
        const isWeeklyOff = isWeeklyOffType(holidayData.type);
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
    const label = STATUS_LABELS[status] || status;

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

  // ============================================
  // LEAVE TAB CELL
  // ============================================
  const getLeaveCell = (status, hours, day) => {
    const dateStr = day
      ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      : null;
    const holidayData = dateStr ? holidaysMap[dateStr] : null;
    const isSunday = dateStr ? isSundayDateStr(dateStr) : false;

    const worked =
      ['P', 'Present', 'D', 'Delayed', 'B', 'Beyond Delay'].includes(status) ||
      (!isNaN(parseFloat(hours)) && parseFloat(hours) > 0);

    if (holidayData || isSunday) {
      const isWeeklyOff = holidayData ? isWeeklyOffType(holidayData.type) : true;
      const holidayName = holidayData ? holidayData.name : 'Sunday (Weekly Off)';
      const baseColor = isWeeklyOff ? '#F59E0B' : '#8B5CF6';
      const baseBg = isWeeklyOff ? '#F59E0B18' : '#8B5CF618';
      const label = isWeeklyOff ? 'WO' : 'H';

      const background = worked
        ? `repeating-linear-gradient(
            45deg,
            #16A34A55 0px,
            #16A34A55 3px,
            transparent 3px,
            transparent 6px
          ), ${baseBg}`
        : baseBg;

      return (
        <span
          title={
            worked
              ? `${holidayName} — Worked (+1 Leave Added)`
              : `${holidayName} — ${isWeeklyOff ? 'Weekly Off' : 'Holiday'}`
          }
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '26px',
            height: '26px',
            borderRadius: '7px',
            background,
            color: worked ? '#16A34A' : baseColor,
            fontWeight: 800,
            fontSize: isWeeklyOff ? '9px' : '10px',
            border: worked
              ? '1px solid #16A34A80'
              : `1px solid ${baseColor}30`,
          }}
        >
          {label}
        </span>
      );
    }

    if (status === 'L' || status === 'Leave') {
      return (
        <span
          title="Leave Taken (-1 from Balance)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '26px',
            height: '26px',
            borderRadius: '7px',
            background: '#3B82F618',
            color: '#3B82F6',
            fontWeight: 800,
            fontSize: '10px',
            border: '1px solid #3B82F630',
          }}
        >
          L
        </span>
      );
    }

    return (
      <span style={{ color: dark ? '#475569' : '#CBD5E1', fontSize: '13px' }}>
        •
      </span>
    );
  };

  // ============================================
  // WORKING HOURS TAB CELL
  // ============================================
  const getHoursCell = (hours, day) => {
    const dateStr = day
      ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      : null;
    const holidayData = dateStr ? holidaysMap[dateStr] : null;

    if (holidayData) {
      const isWeeklyOff = isWeeklyOffType(holidayData.type);
      const holidayName = holidayData.name;

      const baseColor = isWeeklyOff ? '#F59E0B' : '#8B5CF6';
      const baseBg = isWeeklyOff ? '#F59E0B18' : '#8B5CF618';
      const label = isWeeklyOff ? 'WO' : 'H';
      const typeText = isWeeklyOff ? 'weekly off' : 'holiday';

      if (!hours || hours <= 0) {
        return (
          <span
            title={`${holidayName} — ${typeText}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '26px',
              height: '26px',
              borderRadius: '7px',
              background: baseBg,
              color: baseColor,
              fontWeight: 800,
              fontSize: isWeeklyOff ? '9px' : '10px',
              border: `1px solid ${baseColor}30`,
            }}
          >
            {label}
          </span>
        );
      }

      const workedColor = isWeeklyOff ? (dark ? '#FBBF24' : '#000000') : baseColor;
      const workedBg = isWeeklyOff ? '#F59E0B30' : baseBg;
      const workedBorder = isWeeklyOff ? '#F59E0B60' : `${baseColor}80`;

      return (
        <span
          title={`${holidayName} — worked ${hours.toFixed(1)}h`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: '26px',
            height: '26px',
            padding: '0 4px',
            borderRadius: '7px',
            background: workedBg,
            color: workedColor,
            fontWeight: 800,
            fontSize: '9px',
            border: `1px solid ${workedBorder}`,
          }}
        >
          {hours.toFixed(1)}
        </span>
      );
    }

    if (!hours || hours <= 0) {
      return (
        <span style={{ color: dark ? '#475569' : '#CBD5E1', fontSize: '13px' }}>
          •
        </span>
      );
    }

    const color = hours >= 8 ? '#16A34A' : hours >= 4 ? '#F59E0B' : '#EF4444';

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: '26px',
          height: '26px',
          padding: '0 4px',
          borderRadius: '7px',
          background: color + '18',
          color: color,
          fontWeight: 800,
          fontSize: '9px',
          border: `1px solid ${color}30`,
        }}
      >
        {hours.toFixed(1)}
      </span>
    );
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
            Loading...
          </p>
        </div>
      </div>
    );
  }

  // ============================================
  // TABLE CARD
  // ============================================
  const tableColumns =
    activeTab === 'report'
      ? [
          { label: 'Total', color: textSecondary, min: '40px' },
          { label: 'P', color: '#16A34A', min: '28px' },
          { label: 'A', color: '#EF4444', min: '28px' },
          { label: 'F', color: '#F97316', min: '30px' },
          { label: 'D', color: '#F59E0B', min: '28px' },
          { label: 'B', color: '#DC2626', min: '28px' },
          { label: 'L', color: '#3B82F6', min: '28px' },
        ]
      : activeTab === 'hours'
      ? [
          { label: 'Hours', color: '#16A34A', min: '50px' },
          { label: 'P', color: '#16A34A', min: '28px' },
          { label: 'A', color: '#EF4444', min: '28px' },
          { label: 'Avg', color: '#F59E0B', min: '40px' },
        ]
      : [
          { label: 'CF', color: '#8B5CF6', min: '38px', title: 'Carry Forward from previous months' },
          { label: '+Acc', color: '#64748B', min: '38px', title: 'Monthly Accrued (+2.5)' },
          { label: '+H/WO', color: '#16A34A', min: '44px', title: 'Worked on Holiday or Sunday/WO (+1 each)' },
          { label: 'L', color: '#3B82F6', min: '32px', title: 'Leaves Taken this month' },
          { label: 'Rem', color: '#16A34A', min: '44px', title: 'Remaining Leave Balance' },
        ];

  const tableCard = (
    <div
      style={{
        background: cardBg,
        borderRadius: THEME.radiusLg,
        border: `1px solid ${border}`,
        overflow: 'hidden',
        boxShadow: cardShadow,
        ...(isFullscreen
          ? { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }
          : {}),
      }}
    >
      <div
        onDoubleClick={() => setIsFullscreen((v) => !v)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: surfaceBg,
          borderBottom: `1px solid ${border}`,
          cursor: isFullscreen ? 'zoom-out' : 'zoom-in',
          userSelect: 'none',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: textSecondary,
            letterSpacing: '0.3px',
          }}
        >
          {isFullscreen
            ? '📊 FULL VIEW'
            : activeTab === 'leave'
            ? '📅 Monthly Leave & Comp-Off Table'
            : '📊 Monthly Table'}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsFullscreen((v) => !v);
          }}
          title={isFullscreen ? 'Exit full view (Esc)' : 'Expand full view'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            borderRadius: THEME.radiusPill,
            border: `1px solid ${border}`,
            background: cardBg,
            color: '#16A34A',
            fontWeight: 800,
            fontSize: '11px',
            cursor: 'pointer',
            fontFamily: THEME.font,
          }}
        >
          {isFullscreen ? '✕ Exit' : '⛶ Expand'}
        </button>
      </div>

      <div
        style={{
          overflowX: 'auto',
          overflowY: isFullscreen ? 'auto' : 'visible',
          maxWidth: '100%',
          maxHeight: isFullscreen ? '100%' : 'none',
          ...(isFullscreen ? { flex: 1, minHeight: 0 } : {}),
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '12px',
            minWidth: isFullscreen ? '1100px' : '740px',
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
                  top: isFullscreen ? 0 : 'auto',
                  left: 0,
                  background: surfaceBg,
                  minWidth: '120px',
                  zIndex: 3,
                  borderRight: `1px solid ${border}`,
                }}
              >
                👤 Employee
              </th>

              {tableColumns.map((h, i) => (
                <th
                  key={i}
                  title={h.title || h.label}
                  style={{
                    padding: '12px 6px',
                    textAlign: 'center',
                    fontWeight: 800,
                    color: h.color,
                    fontSize: '10px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.3px',
                    minWidth: h.min,
                    position: isFullscreen ? 'sticky' : 'static',
                    top: isFullscreen ? 0 : 'auto',
                    background: isFullscreen ? surfaceBg : 'transparent',
                    zIndex: isFullscreen ? 2 : 'auto',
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
                    position: isFullscreen ? 'sticky' : 'static',
                    top: isFullscreen ? 0 : 'auto',
                    zIndex: isFullscreen ? 2 : 'auto',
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
                  colSpan={1 + tableColumns.length + daysInMonth}
                  style={{ padding: '40px', textAlign: 'center', color: textSecondary }}
                >
                  <div style={{ fontSize: '40px', marginBottom: '8px' }}>📊</div>
                  <p style={{ fontWeight: 700 }}>No data available</p>
                </td>
              </tr>
            ) : (
              reportData.map((emp, idx) => {
                const remColor =
                  emp.remainingLeaveBalance > 0
                    ? '#16A34A'
                    : emp.remainingLeaveBalance === 0
                    ? '#F59E0B'
                    : '#EF4444';

                return (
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
                        minWidth: '120px',
                        zIndex: 1,
                        borderRight: `1px solid ${border}`,
                      }}
                    >
                      <div style={{ fontWeight: 800, color: textPrimary, fontSize: '12px' }}>
                        {emp.name}
                      </div>
                      <div style={{ fontSize: '9px', color: textMuted, fontWeight: 500 }}>
                        {emp.employee_id}
                      </div>
                      {emp.company && (
                        <div
                          style={{
                            fontSize: '8px',
                            color: THEME.purple,
                            fontWeight: 800,
                            marginTop: '2px',
                            letterSpacing: '0.2px',
                          }}
                        >
                          {emp.company}
                        </div>
                      )}
                    </td>

                    {activeTab === 'report' ? (
                      <>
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
                              {emp.forgottenPending}pd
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
                      </>
                    ) : activeTab === 'hours' ? (
                      <>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#16A34A', fontSize: '12px' }}>
                          {emp.totalHours > 0 ? `${emp.totalHours.toFixed(1)}h` : '—'}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#16A34A', fontSize: '12px' }}>
                          {emp.present}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#EF4444', fontSize: '12px' }}>
                          {emp.absent}
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: 800, color: '#F59E0B', fontSize: '12px' }}>
                          {emp.present > 0 && emp.totalHours > 0
                            ? `${(emp.totalHours / emp.present).toFixed(1)}h`
                            : '—'}
                        </td>
                      </>
                    ) : (
                      <>
                        <td
                          title="Carry Forward from prior months"
                          style={{
                            padding: '10px 6px',
                            textAlign: 'center',
                            fontWeight: 800,
                            color: emp.carryForwardLeave < 0 ? '#EF4444' : '#8B5CF6',
                            fontSize: '11px',
                          }}
                        >
                          {emp.carryForwardLeave.toFixed(1)}
                        </td>
                        <td
                          title="Monthly Accrued (+2.5)"
                          style={{
                            padding: '10px 6px',
                            textAlign: 'center',
                            fontWeight: 700,
                            color: textSecondary,
                            fontSize: '11px',
                          }}
                        >
                          +{MONTHLY_LEAVE_ACCRUAL.toFixed(1)}
                        </td>
                        <td
                          title="Extra Leave Earned by Working on Holiday / Sunday (WO)"
                          style={{
                            padding: '10px 6px',
                            textAlign: 'center',
                            fontWeight: 800,
                            color: emp.monthHolidayWorkEarned > 0 ? '#16A34A' : textMuted,
                            fontSize: '11px',
                          }}
                        >
                          {emp.monthHolidayWorkEarned > 0
                            ? `+${emp.monthHolidayWorkEarned}`
                            : '0'}
                        </td>
                        <td
                          title="Leaves Taken this month"
                          style={{
                            padding: '10px 6px',
                            textAlign: 'center',
                            fontWeight: 800,
                            color: emp.monthLeaveTaken > 0 ? '#3B82F6' : textMuted,
                            fontSize: '12px',
                          }}
                        >
                          {emp.monthLeaveTaken}
                        </td>
                        <td
                          title="Remaining Leave Balance"
                          style={{
                            padding: '10px 6px',
                            textAlign: 'center',
                            fontWeight: 900,
                            color: remColor,
                            fontSize: '12px',
                          }}
                        >
                          {emp.remainingLeaveBalance.toFixed(1)}
                        </td>
                      </>
                    )}

                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => (
                      <td
                        key={day}
                        style={{ padding: '6px 2px', textAlign: 'center', fontSize: '11px' }}
                      >
                        {activeTab === 'report'
                          ? getStatusBadge(emp.days?.[day], day)
                          : activeTab === 'hours'
                          ? getHoursCell(emp.dayHours?.[day], day)
                          : getLeaveCell(emp.days?.[day], emp.dayHours?.[day], day)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  // ============================================
  // LEGEND
  // ============================================
  const legend = (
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
      {activeTab === 'report' ? (
        <>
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
        </>
      ) : activeTab === 'hours' ? (
        <>
          {[
            { color: '#16A34A', label: '≥ 8h — Full day' },
            { color: '#F59E0B', label: '4–8h — Half day' },
            { color: '#EF4444', label: '< 4h — Short' },
            { color: '#8B5CF6', label: 'H — Holiday (no work)' },
            { color: '#F59E0B', label: 'WO — Weekly Off (no work)' },
            { color: '#8B5CF680', label: 'Purple number — Worked on holiday' },
            { color: dark ? '#FBBF24' : '#000000', label: 'Worked on weekly off' },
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
        </>
      ) : (
        <>
          {[
            { color: '#3B82F6', label: 'L - Leave Taken (-1)' },
            { color: '#8B5CF6', label: 'H - Holiday' },
            { color: '#F59E0B', label: 'WO - Weekly Off / Sunday' },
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
              H / WO (striped) — Worked (+1 Leave Added)
            </span>
          </div>
          <div style={{ width: '100%', textAlign: 'center', fontSize: '10px', color: textMuted, fontWeight: 600 }}>
            Balance = Carry Forward (CF) + 2.5 Monthly + Holiday/Sunday Worked (+1) − Leaves Taken (L)
          </div>
        </>
      )}
    </div>
  );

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
                  ATTENDANCE REPORT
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
                  COMPANY WIDE MATRIX
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={fetchReportData}
                title="Refresh report"
                aria-label="Refresh report"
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

          {/* Bottom Subtitle & Export CSV Options Button */}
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
              📊 {filterDate ? formatDisplayDate(filterDate) : `${getMonthName(month)} ${year}`} ·{' '}
              {stats.employees} staff
            </span>
            <button
              type="button"
              onClick={openExportModal}
              title="Open CSV export options & filters"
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

      {/* FILTERS */}
      <div style={{ padding: '0 16px 12px' }}>
        {/* Month + Year */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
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

        {/* Click-anywhere date picker */}
        <div
          onClick={handleDateBlockClick}
          style={{
            width: '100%',
            position: 'relative',
            padding: '12px 14px',
            borderRadius: THEME.radiusMd,
            border: `1px solid ${filterDate ? '#16A34A' : border}`,
            background: cardBg,
            color: filterDate ? textPrimary : textMuted,
            fontSize: '13px',
            fontWeight: 600,
            fontFamily: THEME.font,
            cursor: 'pointer',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            userSelect: 'none',
            marginBottom: '8px',
            transition: 'border-color 0.2s',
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
            {formatDisplayDate(filterDate)}
          </span>
          {filterDate ? (
            <button
              type="button"
              onClick={handleClearDate}
              aria-label="Clear date"
              title="Clear date"
              style={{
                background: 'transparent',
                border: 'none',
                color: textMuted,
                fontSize: '14px',
                cursor: 'pointer',
                padding: '2px 6px',
                borderRadius: '6px',
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          ) : (
            <span style={{ fontSize: '16px', flexShrink: 0 }}>📅</span>
          )}

          <input
            ref={dateInputRef}
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            style={{
              position: 'absolute',
              opacity: 0,
              width: '100%',
              height: '100%',
              top: 0,
              left: 0,
              border: 'none',
              cursor: 'pointer',
              pointerEvents: 'none',
            }}
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>

        {/* Searchable Company */}
        {companies.length > 0 && (
          <div style={{ marginBottom: '8px' }}>
            <SearchableDropdown
              value={selectedCompany}
              onChange={(v) => {
                setSelectedCompany(v);
                setSelectedEmployee('all');
              }}
              options={companyOptions}
              placeholder="All Companies"
              searchPlaceholder="Search companies..."
              icon="🏛️"
              dark={dark}
              cardBg={cardBg}
              surfaceBg={surfaceBg}
              textPrimary={textPrimary}
              textMuted={textMuted}
              border={border}
            />
          </div>
        )}

        {/* Searchable Department + Employee */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
          }}
        >
          <SearchableDropdown
            value={selectedDepartment}
            onChange={(v) => {
              setSelectedDepartment(v);
              setSelectedEmployee('all');
            }}
            options={departmentOptions}
            placeholder="All Depts"
            searchPlaceholder="Search departments..."
            icon="🏢"
            dark={dark}
            cardBg={cardBg}
            surfaceBg={surfaceBg}
            textPrimary={textPrimary}
            textMuted={textMuted}
            border={border}
          />

          <SearchableDropdown
            value={selectedEmployee}
            onChange={(v) => setSelectedEmployee(v)}
            options={employeeOptions}
            placeholder="All Employees"
            searchPlaceholder="Search name, ID..."
            icon="👥"
            dark={dark}
            cardBg={cardBg}
            surfaceBg={surfaceBg}
            textPrimary={textPrimary}
            textMuted={textMuted}
            border={border}
          />
        </div>

        {/* Active Filter Reset Bar */}
        {hasActiveFilters && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              marginTop: '8px',
            }}
          >
            <button
              type="button"
              onClick={handleResetFilters}
              style={{
                padding: '4px 11px',
                borderRadius: THEME.radiusPill,
                border: `1px solid ${border}`,
                background: cardBg,
                color: textSecondary,
                fontSize: '10.5px',
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: THEME.font,
              }}
            >
              ↺ Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* TAB SWITCHER — Report | Working Hours | Leave */}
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
            { key: 'report', label: '📋 Report' },
            { key: 'hours', label: '⏱️ Working Hours' },
            { key: 'leave', label: '📅 Leave' },
          ].map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                style={{
                  flex: 1,
                  padding: '10px 6px',
                  borderRadius: THEME.radiusPill,
                  border: 'none',
                  background: active ? pillActiveBg : 'transparent',
                  color: active ? '#16A34A' : textSecondary,
                  fontWeight: active ? 800 : 600,
                  fontSize: '11px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: active ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
                  fontFamily: THEME.font,
                  whiteSpace: 'nowrap',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* STATS GRID — Report tab only */}
      {activeTab === 'report' && (
        <div style={{ padding: '0 16px 16px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
            }}
          >
            {[
              { value: stats.present, label: 'Present', color: '#16A34A', icon: '✓' },
              { value: stats.delayed, label: 'Delayed', color: THEME.amber, icon: '⏳' },
              { value: stats.beyondDelay, label: 'Beyond', color: THEME.red, icon: '🚫' },
              { value: stats.absent, label: 'Absent', color: THEME.red, icon: '✕' },
              { value: stats.leave, label: 'Leave', color: THEME.blue, icon: '📅' },
              { value: stats.forgotten, label: 'Forgot Out', color: THEME.orange, icon: '⚠️' },
            ].map((stat, idx) => (
              <div
                key={idx}
                style={{
                  background: cardBg,
                  borderRadius: THEME.radiusMd,
                  padding: '12px 8px 10px',
                  textAlign: 'center',
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div style={{ fontSize: '12px', marginBottom: '3px', opacity: 0.9 }}>
                  {stat.icon}
                </div>
                <div
                  style={{
                    fontSize: '20px',
                    fontWeight: 800,
                    color: stat.color,
                    lineHeight: 1,
                    letterSpacing: '-0.5px',
                    marginBottom: '3px',
                  }}
                >
                  {stat.value}
                </div>
                <div
                  style={{
                    fontSize: '8px',
                    fontWeight: 700,
                    color: textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.3px',
                  }}
                >
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TABLE — normal or fullscreen */}
      {isFullscreen ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: pageBg,
            padding: '16px',
            overflow: 'auto',
            display: 'flex',
            flexDirection: 'column',
            fontFamily: THEME.font,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            <div style={{ fontSize: '13px', fontWeight: 800, color: textPrimary }}>
              📊 {getMonthName(month)} {year} ·{' '}
              {activeTab === 'report'
                ? 'Report'
                : activeTab === 'hours'
                ? 'Working Hours'
                : 'Leave & Balance'}
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              style={{
                padding: '8px 14px',
                borderRadius: THEME.radiusPill,
                border: `1px solid ${border}`,
                background: cardBg,
                color: textPrimary,
                fontWeight: 700,
                fontSize: '12px',
                cursor: 'pointer',
                fontFamily: THEME.font,
              }}
            >
              ✕ Exit (Esc)
            </button>
          </div>

          {tableCard}
          {legend}
        </div>
      ) : (
        <div style={{ padding: '0 16px 16px' }}>
          {tableCard}
          {legend}
        </div>
      )}

      {/* ============================================
          ADMIN EXPORT CSV OPTIONS & FILTER MODAL
         ============================================ */}
      {showExportModal && (
        <div
          onClick={() => !exporting && setShowExportModal(false)}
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
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '22px',
              maxWidth: '430px',
              width: '100%',
              maxHeight: '90vh',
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
                alignItems: 'center',
                marginBottom: '16px',
                paddingBottom: '12px',
                borderBottom: `1px solid ${border}`,
              }}
            >
              <div>
                <div style={{ fontSize: '17px', fontWeight: 800, color: textPrimary }}>
                  📥 Export CSV Options
                </div>
                <div style={{ fontSize: '11px', color: textMuted, fontWeight: 600, marginTop: '2px' }}>
                  Select report format & filters to download
                </div>
              </div>
              <button
                type="button"
                onClick={() => !exporting && setShowExportModal(false)}
                aria-label="Close"
                style={{
                  fontSize: '22px',
                  color: textMuted,
                  background: 'none',
                  border: 'none',
                  padding: '4px',
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            {/* Report Format Selector */}
            <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                1. Report Type
              </label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '6px',
                }}
              >
                {[
                  { key: 'report', label: '📋 Attendance Report' },
                  { key: 'hours', label: '⏱️ Working Hours' },
                  { key: 'leave', label: '📅 Leave & Balance' },
                  { key: 'combined', label: '📊 All Combined' },
                ].map((opt) => {
                  const active = expType === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setExpType(opt.key)}
                      style={{
                        padding: '9px 10px',
                        borderRadius: '10px',
                        border: `1.5px solid ${active ? '#16A34A' : border}`,
                        background: active
                          ? 'rgba(22, 163, 74, 0.14)'
                          : surfaceBg,
                        color: active ? '#16A34A' : textPrimary,
                        fontSize: '11.5px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        fontFamily: THEME.font,
                        textAlign: 'left',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Month & Year */}
            <div style={{ marginBottom: '12px' }}>
              <label
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                2. Month & Year
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <select
                  value={expMonth}
                  onChange={(e) => setExpMonth(parseInt(e.target.value, 10))}
                  style={{ ...selectBoxStyle, background: surfaceBg }}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {getMonthName(m)}
                    </option>
                  ))}
                </select>
                <select
                  value={expYear}
                  onChange={(e) => setExpYear(parseInt(e.target.value, 10))}
                  style={{ ...selectBoxStyle, background: surfaceBg }}
                >
                  {Array.from({ length: 5 }, (_, i) => _istYear - i).map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Company Filter */}
            {companies.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <label
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    color: textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    display: 'block',
                    marginBottom: '6px',
                  }}
                >
                  3. Company
                </label>
                <SearchableDropdown
                  value={expCompany}
                  onChange={(v) => {
                    setExpCompany(v);
                    setExpEmployee('all');
                  }}
                  options={companyOptions}
                  placeholder="All Companies"
                  searchPlaceholder="Search companies..."
                  icon="🏛️"
                  dark={dark}
                  cardBg={surfaceBg}
                  surfaceBg={cardBg}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                />
              </div>
            )}

            {/* Department Filter */}
            {departments.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <label
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    color: textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    display: 'block',
                    marginBottom: '6px',
                  }}
                >
                  4. Department
                </label>
                <SearchableDropdown
                  value={expDepartment}
                  onChange={(v) => {
                    setExpDepartment(v);
                    setExpEmployee('all');
                  }}
                  options={departmentOptions}
                  placeholder="All Departments"
                  searchPlaceholder="Search departments..."
                  icon="🏢"
                  dark={dark}
                  cardBg={surfaceBg}
                  surfaceBg={cardBg}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                />
              </div>
            )}

            {/* Employee Filter */}
            <div style={{ marginBottom: '14px' }}>
              <label
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  display: 'block',
                  marginBottom: '6px',
                }}
              >
                5. Employee
              </label>
              <SearchableDropdown
                value={expEmployee}
                onChange={(v) => setExpEmployee(v)}
                options={exportEmployeeOptions}
                placeholder="All Employees"
                searchPlaceholder="Search name, ID..."
                icon="👥"
                dark={dark}
                cardBg={surfaceBg}
                surfaceBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
            </div>

            {/* Include Day-by-Day Columns Toggle */}
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '12px',
                background: surfaceBg,
                border: `1px solid ${border}`,
                marginBottom: '16px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={expIncludeDays}
                onChange={(e) => setExpIncludeDays(e.target.checked)}
                style={{
                  width: '17px',
                  height: '17px',
                  accentColor: '#16A34A',
                  cursor: 'pointer',
                  margin: 0,
                }}
              />
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: textPrimary }}>
                  Include Day-by-Day Columns (1–{new Date(expYear, expMonth, 0).getDate()})
                </div>
                <div style={{ fontSize: '10px', color: textMuted, fontWeight: 600 }}>
                  Uncheck for a compact summary-only CSV
                </div>
              </div>
            </label>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                disabled={exporting}
                style={{
                  flex: 1,
                  padding: '13px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: exporting ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRunCustomExport}
                disabled={exporting}
                style={{
                  flex: 1.5,
                  padding: '13px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: exporting
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13.5px',
                  cursor: exporting ? 'wait' : 'pointer',
                  boxShadow: exporting
                    ? 'none'
                    : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                }}
              >
                {exporting ? '⏳ Generating...' : '⬇ Download CSV'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default AdminAttendanceReport;