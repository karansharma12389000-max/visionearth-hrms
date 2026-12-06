// src/pages/admin/AttendanceHistory.jsx
//
// Vision Earth HRMS — Executive Admin Attendance History
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing Supabase queries, route timeline builder, screenshot viewer & CSV export preserved untouched
// ✅ Live Status Breakdown & Filter Pills (All / P / D / B / A / L / F / 📸 Screenshot)
// ✅ Quick Prev/Next Day stepper arrows (‹ / ›) when viewing a specific date
// ✅ Instant Quick-Export CSV of visible rows + full multi-filter Download Report modal

import React, { useState, useEffect, useRef, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import {
  getTodayIST,
  formatDate,
  getStatusColor,
  getStatusLabel,
  getMonthName,
} from '../../utils/helpers';
import { addDaysIST } from '../../utils/timeUtils';
import { buildCSV, downloadCSV, timestamp } from '../../utils/csvExport';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import LiveMapPreview, { parseGps } from '../../components/LiveMapPreview';

// ============================================
// SEARCHABLE DROPDOWN (shared)
// ============================================
const SearchableDropdown = ({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'Search...',
  dark,
  cardBg,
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
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%' }}>
      <div
        onClick={handleToggle}
        style={{
          width: '100%',
          padding: '11px 12px',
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
        <span style={{ color: textMuted, fontSize: '11px', flexShrink: 0 }}>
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
          <div
            style={{
              padding: '8px',
              borderBottom: `1px solid ${border}`,
            }}
          >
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
                background: dark ? '#0F172A' : '#F8FAFC',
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
                      if (!isSel)
                        e.currentTarget.style.background = 'transparent';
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
// SMART TIME FORMATTER
// ============================================
const formatFlexTime = (value) => {
  if (value === null || value === undefined || value === '') return '—';

  if (
    typeof value === 'string' &&
    /^\d{1,2}:\d{2}(:\d{2})?$/.test(value.trim())
  ) {
    const [hStr, mStr] = value.trim().split(':');
    let h = parseInt(hStr, 10);
    const m = mStr.padStart(2, '0');
    const ampm = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }

  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return '—';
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

// ============================================
// ROBUST TIME PARSER
// ============================================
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

// ============================================
// LOCATION RESOLVER
// ============================================
const resolveLocationLabel = (address, gps) => {
  const trimmed = (address || '').trim();
  if (trimmed) return trimmed;

  const gpsParsed = parseGps(gps);
  if (gpsParsed) {
    return `${gpsParsed.lat.toFixed(5)}, ${gpsParsed.lng.toFixed(5)}`;
  }
  return null;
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

// ============================================
// PING COUNT HELPER
// ============================================
const fetchPingCount = async (employeeId, dateStr) => {
  if (!employeeId || !dateStr) return 0;
  try {
    const dayStart = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
    const dayEnd = new Date(`${dateStr}T23:59:59.999+05:30`).toISOString();
    const { count, error } = await supabase
      .from('location_pings')
      .select('id', { count: 'exact', head: true })
      .eq('employee_id', employeeId)
      .gte('ping_time', dayStart)
      .lte('ping_time', dayEnd);
    if (error) return 0;
    return count || 0;
  } catch {
    return 0;
  }
};

// ============================================
// FETCH CHECK-IN/OUT ADDRESSES
// ============================================
const fetchCheckInOutForDay = async (employeeId, dateStr) => {
  if (!employeeId || !dateStr) return null;
  try {
    const dayStart = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
    const dayEnd = new Date(`${dateStr}T23:59:59.999+05:30`).toISOString();

    const { data, error } = await supabase
      .from('check_in_out')
      .select(
        'id, check_in_time, check_out_time, check_in_address, check_out_address, check_in_gps, check_out_gps, status'
      )
      .eq('employee_id', employeeId)
      .gte('check_in_time', dayStart)
      .lte('check_in_time', dayEnd)
      .order('check_in_time', { ascending: false })
      .limit(1);

    if (error) {
      console.warn('check_in_out fetch error:', error.message);
      return null;
    }
    return (data && data[0]) || null;
  } catch (err) {
    console.warn('fetchCheckInOutForDay failed:', err);
    return null;
  }
};

const hasRouteData = (record, pingCount) => {
  if (pingCount >= 1) return true;
  if (record?.check_in_gps || record?.check_out_gps) return true;
  return false;
};

const normalizeStatusCode = (status) => {
  const map = {
    P: 'P',
    Present: 'P',
    D: 'D',
    Delayed: 'D',
    B: 'B',
    'Beyond Delay': 'B',
    A: 'A',
    Absent: 'A',
    L: 'L',
    Leave: 'L',
    F: 'F',
    Forgotten: 'F',
  };
  return map[status] || 'OTHER';
};

export const AdminAttendanceHistory = () => {
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  const [loading, setLoading] = useState(true);
  const [attendanceData, setAttendanceData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showScreenshotModal, setShowScreenshotModal] = useState(false);

  const [showTimelineModal, setShowTimelineModal] = useState(false);
  const [timelinePings, setTimelinePings] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [recordPingCount, setRecordPingCount] = useState(0);

  const pingCountCacheRef = useRef({});

  const [viewMode, setViewMode] = useState('today');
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
  const [filterDate, setFilterDate] = useState('');
  const [selectedEmployee, setSelectedEmployee] = useState('all');
  const [employees, setEmployees] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [designations, setDesignations] = useState([]);

  const dateInputRef = useRef(null);

  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [dlYear, setDlYear] = useState(_istYear);
  const [dlMonth, setDlMonth] = useState('all');
  const [dlCompany, setDlCompany] = useState('all');
  const [dlDesignation, setDlDesignation] = useState('all');
  const [dlEmployee, setDlEmployee] = useState('all');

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

  const fetchEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('id, name, employee_id, company, designation, department')
        .order('name');
      if (error) throw error;
      setEmployees(data || []);
      setCompanies([
        ...new Set((data || []).map((e) => e.company).filter(Boolean)),
      ]);
      setDesignations([
        ...new Set(
          (data || [])
            .map((e) => e.designation || e.department)
            .filter(Boolean)
        ),
      ]);
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const fetchAttendanceHistory = async (startDate, endDate) => {
    try {
      setLoading(true);

      let query = supabase
        .from('attendance')
        .select('*')
        .order('attendance_date', { ascending: false });

      if (startDate && endDate) {
        query = query
          .gte('attendance_date', startDate)
          .lte('attendance_date', endDate);
      }

      const { data: attData, error: attError } = await query;
      if (attError) throw attError;

      const { data: empData, error: empError } = await supabase
        .from('employees')
        .select('id, name, employee_id, department');

      if (empError) throw empError;

      const combinedData =
        attData?.map((item) => ({
          ...item,
          employee: empData?.find((emp) => emp.id === item.employee_id) || null,
        })) || [];

      setAttendanceData(combinedData);
      applyFilters(combinedData);
    } catch (error) {
      console.error('Error fetching attendance history:', error);
      toast.error('Failed to load attendance history');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (data = attendanceData) => {
    let filtered = [...data];
    const today = getTodayIST();

    if (viewMode === 'today') {
      filtered = filtered.filter((a) => a.attendance_date === today);
    } else if (viewMode === 'month') {
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      filtered = filtered.filter((a) =>
        a.attendance_date?.startsWith(monthStr)
      );
    }

    if (filterDate) {
      filtered = filtered.filter((a) => a.attendance_date === filterDate);
    }

    if (selectedEmployee !== 'all') {
      filtered = filtered.filter((a) => a.employee_id === selectedEmployee);
    }

    setFilteredData(filtered);
  };

  useEffect(() => {
    fetchEmployees();
    const today = getTodayIST();
    fetchAttendanceHistory(today, today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    applyFilters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, month, year, filterDate, selectedEmployee, attendanceData]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (showTimelineModal) setShowTimelineModal(false);
        else if (showScreenshotModal) setShowScreenshotModal(false);
        else if (showDetailModal) setShowDetailModal(false);
        else if (showDownloadModal && !downloading) setShowDownloadModal(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [
    showDetailModal,
    showScreenshotModal,
    showTimelineModal,
    showDownloadModal,
    downloading,
  ]);

  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    setStatusFilter('ALL');
    const today = getTodayIST();

    if (mode === 'today') {
      fetchAttendanceHistory(today, today);
      setFilterDate('');
    } else if (mode === 'month') {
      const mm = String(month).padStart(2, '0');
      const lastDay = new Date(year, month, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      fetchAttendanceHistory(`${year}-${mm}-01`, `${year}-${mm}-${dd}`);
      setFilterDate('');
    } else if (mode === 'all') {
      fetchAttendanceHistory(null, null);
      setFilterDate('');
    }
  };

  const handleMonthYearChange = (newMonth, newYear) => {
    setMonth(newMonth);
    setYear(newYear);
    if (viewMode === 'month') {
      const mm = String(newMonth).padStart(2, '0');
      const lastDay = new Date(newYear, newMonth, 0).getDate();
      const dd = String(lastDay).padStart(2, '0');
      fetchAttendanceHistory(`${newYear}-${mm}-01`, `${newYear}-${mm}-${dd}`);
    }
  };

  const handleDateSearch = () => {
    if (!filterDate) {
      toast.error('Please select a date');
      return;
    }
    setViewMode('custom');
    fetchAttendanceHistory(filterDate, filterDate);
  };

  const handleStepDate = (delta) => {
    const base =
      filterDate || (viewMode === 'today' ? getTodayIST() : getTodayIST());
    const nextDate = addDaysIST(base, delta);
    if (!nextDate) return;
    setFilterDate(nextDate);
    setViewMode('custom');
    fetchAttendanceHistory(nextDate, nextDate);
  };

  const handleDateBlockClick = () => {
    if (!dateInputRef.current) return;
    try {
      if (typeof dateInputRef.current.showPicker === 'function') {
        dateInputRef.current.showPicker();
      }
    } catch {
      // Native tap on the input handles the fallback
    }
  };

  const handleDateBlockKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleDateBlockClick();
    }
  };

  const resetFilters = () => {
    setViewMode('today');
    setFilterDate('');
    setSelectedEmployee('all');
    setStatusFilter('ALL');
    const today = getTodayIST();
    fetchAttendanceHistory(today, today);
  };

  const getViewLabel = () => {
    if (viewMode === 'today') return `Today · ${formatDate(getTodayIST())}`;
    if (viewMode === 'month') return `${getMonthName(month)} ${year}`;
    if (viewMode === 'custom' && filterDate) return formatDate(filterDate);
    return 'All Records';
  };

  // ============================================
  // STATUS COUNTS & VISIBLE LIST
  // ============================================
  const statusSummary = useMemo(() => {
    const counts = { P: 0, D: 0, B: 0, A: 0, L: 0, F: 0, SCREENSHOT: 0 };
    filteredData.forEach((item) => {
      const code = normalizeStatusCode(item.status);
      if (counts[code] !== undefined) counts[code] += 1;
      if (item.timeline_screenshot_url) counts.SCREENSHOT += 1;
    });
    return counts;
  }, [filteredData]);

  const displayedData = useMemo(() => {
    if (statusFilter === 'ALL') return filteredData;
    if (statusFilter === 'SCREENSHOT') {
      return filteredData.filter((item) => !!item.timeline_screenshot_url);
    }
    return filteredData.filter(
      (item) => normalizeStatusCode(item.status) === statusFilter
    );
  }, [filteredData, statusFilter]);

  const handleQuickExportVisible = () => {
    if (displayedData.length === 0) {
      toast.error('No visible records to export');
      return;
    }

    const formatDateForCSV = (iso) => {
      if (!iso) return '';
      const s = String(iso).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split('-');
        return `${d}-${m}-${y}`;
      }
      return s;
    };

    const rows = displayedData.map((a) => ({
      employee_name: a.employee?.name || '',
      employee_id: a.employee?.employee_id || '',
      date: formatDateForCSV(a.attendance_date),
      status: a.status || '',
      check_in: a.check_in_time || '',
      check_out: a.check_out_time || '',
      working_hours: a.working_hours ?? '',
      reporting_location: a.reporting_location || '',
      project1: a.project1 || '',
      remarks: a.remarks || '',
    }));

    const columns = [
      { key: 'employee_name', label: 'Employee Name' },
      { key: 'employee_id', label: 'Employee ID' },
      { key: 'date', label: 'Date' },
      { key: 'status', label: 'Status' },
      { key: 'check_in', label: 'Check In' },
      { key: 'check_out', label: 'Check Out' },
      { key: 'working_hours', label: 'Working Hours' },
      { key: 'reporting_location', label: 'Reporting Location' },
      { key: 'project1', label: 'Project 1' },
      { key: 'remarks', label: 'Remarks' },
    ];

    const csv = buildCSV(rows, columns, {
      textColumns: ['date', 'check_in', 'check_out'],
    });
    downloadCSV(`attendance-view-${timestamp()}.csv`, csv);
    toast.success(`Exported ${rows.length} visible record(s)`);
  };

  const handleCardClick = async (record) => {
    setSelectedRecord(record);
    setRecordPingCount(0);
    setTimelinePings([]);
    setShowDetailModal(true);

    if (record.attendance_date && record.employee_id) {
      const cacheKey = `${record.employee_id}_${record.attendance_date}`;
      const cached = pingCountCacheRef.current[cacheKey];
      if (cached !== undefined) {
        setRecordPingCount(cached);
        return;
      }

      const count = await fetchPingCount(
        record.employee_id,
        record.attendance_date
      );
      pingCountCacheRef.current[cacheKey] = count;
      setRecordPingCount(count);
    }
  };

  const handleViewTimeline = async () => {
    if (!selectedRecord) return;
    setShowTimelineModal(true);
    setTimelineLoading(true);
    setTimelinePings([]);

    try {
      const dateStr = selectedRecord.attendance_date;
      const dayStart = new Date(`${dateStr}T00:00:00+05:30`).toISOString();
      const dayEnd = new Date(
        `${dateStr}T23:59:59.999+05:30`
      ).toISOString();

      const [pingsRes, cioRes] = await Promise.all([
        supabase
          .from('location_pings')
          .select('*')
          .eq('employee_id', selectedRecord.employee_id)
          .gte('ping_time', dayStart)
          .lte('ping_time', dayEnd)
          .order('ping_time', { ascending: true }),
        fetchCheckInOutForDay(selectedRecord.employee_id, dateStr),
      ]);

      const pingsData = pingsRes.data || [];
      const cio = cioRes;

      const checkInAddress =
        (cio && cio.check_in_address) ||
        selectedRecord.check_in_address ||
        null;

      const checkOutAddress =
        (cio && cio.check_out_address) ||
        selectedRecord.check_out_address ||
        null;

      const checkInGps =
        (cio && cio.check_in_gps) || selectedRecord.check_in_gps || null;

      const checkOutGps =
        (cio && cio.check_out_gps) || selectedRecord.check_out_gps || null;

      const checkInTime =
        (cio && cio.check_in_time) ||
        parseAttendanceTime(dateStr, selectedRecord.check_in_time);
      const checkOutTime =
        (cio && cio.check_out_time) ||
        parseAttendanceTime(dateStr, selectedRecord.check_out_time);

      const events = [];

      const ciGps = parseGps(checkInGps);
      if (checkInTime && ciGps) {
        const dt =
          checkInTime instanceof Date ? checkInTime : new Date(checkInTime);
        if (!isNaN(dt.getTime())) {
          events.push({
            type: 'checkin',
            time: dt.toISOString(),
            lat: ciGps.lat,
            lng: ciGps.lng,
            accuracy: null,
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
          accuracy: p.accuracy,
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
            accuracy: null,
            location_name: resolveLocationLabel(checkOutAddress, checkOutGps),
          });
        }
      }

      events.sort((a, b) => new Date(a.time) - new Date(b.time));
      setTimelinePings(events);
    } catch (err) {
      console.error('Timeline fetch failed:', err);
      setTimelinePings([]);
    } finally {
      setTimelineLoading(false);
    }
  };

  const getProjects = (record) => {
    const projects = [];
    for (let i = 1; i <= 6; i++) {
      if (record[`project${i}`]) {
        projects.push({
          name: record[`project${i}`],
          details: record[`project${i}_details`] || '',
        });
      }
    }
    return projects;
  };

  const employeeOptions = useMemo(() => {
    return [
      { value: 'all', label: 'All Employees', subLabel: '' },
      ...employees.map((emp) => ({
        value: emp.id,
        label: emp.name,
        subLabel: `${emp.employee_id}${
          emp.department ? ` · ${emp.department}` : ''
        }`,
      })),
    ];
  }, [employees]);

  const handleDownloadReport = async () => {
    try {
      setDownloading(true);

      let startDate = null;
      let endDate = null;

      if (dlMonth === 'all') {
        startDate = `${dlYear}-01-01`;
        endDate = `${dlYear}-12-31`;
      } else {
        const mm = String(dlMonth).padStart(2, '0');
        const lastDay = new Date(dlYear, dlMonth, 0).getDate();
        startDate = `${dlYear}-${mm}-01`;
        endDate = `${dlYear}-${mm}-${String(lastDay).padStart(2, '0')}`;
      }

      let empQ = supabase
        .from('employees')
        .select('id, name, employee_id, company, designation, department');

      if (dlCompany !== 'all') empQ = empQ.eq('company', dlCompany);
      if (dlDesignation !== 'all') {
        empQ = empQ.or(
          `designation.eq.${dlDesignation},department.eq.${dlDesignation}`
        );
      }
      if (dlEmployee !== 'all') empQ = empQ.eq('id', dlEmployee);

      const { data: empData, error: empErr } = await empQ;
      if (empErr) throw empErr;

      const empIds = (empData || []).map((e) => e.id);
      if (empIds.length === 0) {
        toast.error('No employees match the selected filters');
        setDownloading(false);
        return;
      }

      const { data: attData, error: attErr } = await supabase
        .from('attendance')
        .select('*')
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate)
        .in('employee_id', empIds)
        .order('attendance_date', { ascending: false });

      if (attErr) throw attErr;

      const formatDateForCSV = (iso) => {
        if (!iso) return '';
        const s = String(iso).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
          const [y, m, d] = s.split('-');
          return `${d}-${m}-${y}`;
        }
        if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
          const [y, m, d] = s.slice(0, 10).split('-');
          return `${d}-${m}-${y}`;
        }
        return s;
      };

      const rows = (attData || []).map((a) => {
        const emp = empData.find((e) => e.id === a.employee_id) || {};
        return {
          employee_name: emp.name || '',
          employee_id: emp.employee_id || '',
          company: emp.company || '',
          designation: emp.designation || emp.department || '',
          date: formatDateForCSV(a.attendance_date),
          status: a.status || '',
          check_in: a.check_in_time || '',
          check_out: a.check_out_time || '',
          working_hours: a.working_hours ?? '',
          reporting_location: a.reporting_location || '',
          project1: a.project1 || '',
          project1_details: a.project1_details || '',
          project2: a.project2 || '',
          project2_details: a.project2_details || '',
          project3: a.project3 || '',
          project3_details: a.project3_details || '',
          project4: a.project4 || '',
          project4_details: a.project4_details || '',
          project5: a.project5 || '',
          project5_details: a.project5_details || '',
          project6: a.project6 || '',
          project6_details: a.project6_details || '',
          remarks: a.remarks || '',
          timeline_screenshot_url: a.timeline_screenshot_url || '',
          timeline_screenshot_required: a.timeline_screenshot_required
            ? 'Yes'
            : 'No',
        };
      });

      if (rows.length === 0) {
        toast.error('No attendance records found for the selected filters');
        setDownloading(false);
        return;
      }

      const columns = [
        { key: 'employee_name', label: 'Employee Name' },
        { key: 'employee_id', label: 'Employee ID' },
        { key: 'company', label: 'Company' },
        { key: 'designation', label: 'Designation' },
        { key: 'date', label: 'Date' },
        { key: 'status', label: 'Status' },
        { key: 'check_in', label: 'Check In' },
        { key: 'check_out', label: 'Check Out' },
        { key: 'working_hours', label: 'Working Hours' },
        { key: 'reporting_location', label: 'Reporting Location' },
        { key: 'project1', label: 'Project 1' },
        { key: 'project1_details', label: 'Project 1 Details' },
        { key: 'project2', label: 'Project 2' },
        { key: 'project2_details', label: 'Project 2 Details' },
        { key: 'project3', label: 'Project 3' },
        { key: 'project3_details', label: 'Project 3 Details' },
        { key: 'project4', label: 'Project 4' },
        { key: 'project4_details', label: 'Project 4 Details' },
        { key: 'project5', label: 'Project 5' },
        { key: 'project5_details', label: 'Project 5 Details' },
        { key: 'project6', label: 'Project 6' },
        { key: 'project6_details', label: 'Project 6 Details' },
        { key: 'remarks', label: 'Remarks' },
        { key: 'timeline_screenshot_url', label: 'Timeline Screenshot' },
        {
          key: 'timeline_screenshot_required',
          label: 'Screenshot Required?',
        },
      ];

      const csv = buildCSV(rows, columns, {
        linkColumns: ['timeline_screenshot_url'],
        textColumns: ['date', 'check_in', 'check_out'],
      });

      const filename = `attendance-report-${dlYear}${
        dlMonth === 'all' ? '-all' : '-' + String(dlMonth).padStart(2, '0')
      }-${timestamp()}.csv`;

      downloadCSV(filename, csv);

      toast.success(`Downloaded ${rows.length} records`);
      setShowDownloadModal(false);
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to generate report');
    } finally {
      setDownloading(false);
    }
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
                  ATTENDANCE HISTORY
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
                  ALL STAFF LOGS
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setShowDownloadModal(true)}
                title="Download full CSV report"
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  border: `1px solid ${
                    dark ? 'rgba(74, 222, 128, 0.28)' : '#BBF7D0'
                  }`,
                  background: dark ? 'rgba(34, 197, 94, 0.14)' : '#F0FDF4',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: dark ? '#4ADE80' : '#15803D',
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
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

          {/* Bottom Subtitle & Quick CSV Pill */}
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
              📋 {getViewLabel()}
            </span>
            <button
              type="button"
              onClick={handleQuickExportVisible}
              title="Export visible records to CSV"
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
              📥 Quick CSV
            </button>
          </div>
        </div>
      </div>

      {/* VIEW MODE TABS */}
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
            { key: 'month', label: 'This Month' },
            { key: 'all', label: 'All' },
          ].map((v) => {
            const active = viewMode === v.key;
            return (
              <button
                key={v.key}
                type="button"
                onClick={() => handleViewModeChange(v.key)}
                style={{
                  flex: 1,
                  padding: '9px 6px',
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
                }}
              >
                {v.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={resetFilters}
            title="Reset filters"
            style={{
              padding: '9px 12px',
              borderRadius: THEME.radiusPill,
              border: 'none',
              background: 'transparent',
              color: textSecondary,
              fontWeight: 700,
              fontSize: '11px',
              cursor: 'pointer',
              fontFamily: THEME.font,
            }}
          >
            🔄
          </button>
        </div>
      </div>

      {/* FILTER ROW */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <select
            value={month}
            onChange={(e) =>
              handleMonthYearChange(parseInt(e.target.value, 10), year)
            }
            style={{
              flex: 1,
              padding: '11px 12px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '12px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
              cursor: 'pointer',
              appearance: 'none',
              backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 10px center',
              backgroundSize: '14px',
              paddingRight: '32px',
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
            onChange={(e) =>
              handleMonthYearChange(month, parseInt(e.target.value, 10))
            }
            style={{
              flex: 1,
              padding: '11px 12px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '12px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
              cursor: 'pointer',
              appearance: 'none',
              backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2394A3B8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 10px center',
              backgroundSize: '14px',
              paddingRight: '32px',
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

        {/* Date Picker + Prev/Next Day Arrows + Search Button */}
        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
          <button
            type="button"
            onClick={() => handleStepDate(-1)}
            title="Previous Day"
            aria-label="Previous Day"
            style={{
              width: '36px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: THEME.font,
              flexShrink: 0,
            }}
          >
            ‹
          </button>

          <div
            role="button"
            tabIndex={0}
            aria-label="Select date"
            onClick={handleDateBlockClick}
            onKeyDown={handleDateBlockKeyDown}
            style={{
              flex: 1,
              position: 'relative',
              padding: '11px 12px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: filterDate ? textPrimary : textMuted,
              fontSize: '12px',
              fontWeight: 600,
              fontFamily: THEME.font,
              cursor: 'pointer',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              userSelect: 'none',
              outline: 'none',
            }}
          >
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                flex: 1,
                pointerEvents: 'none',
              }}
            >
              {filterDate ? formatDate(filterDate) : 'dd-mm-yyyy'}
            </span>
            <span
              style={{ fontSize: '14px', flexShrink: 0, pointerEvents: 'none' }}
            >
              📅
            </span>

            <input
              ref={dateInputRef}
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              aria-label="Date"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                opacity: 0,
                border: 'none',
                padding: 0,
                margin: 0,
                cursor: 'pointer',
                background: 'transparent',
                color: 'transparent',
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => handleStepDate(1)}
            title="Next Day"
            aria-label="Next Day"
            style={{
              width: '36px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '15px',
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: THEME.font,
              flexShrink: 0,
            }}
          >
            ›
          </button>

          <button
            type="button"
            onClick={handleDateSearch}
            style={{
              padding: '11px 14px',
              borderRadius: THEME.radiusMd,
              border: 'none',
              background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(22, 163, 74, 0.28)',
              fontFamily: THEME.font,
              letterSpacing: '0.3px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0,
            }}
          >
            🔍 Search
          </button>
        </div>

        {/* Searchable Employee */}
        <SearchableDropdown
          value={selectedEmployee}
          onChange={(v) => setSelectedEmployee(v)}
          options={employeeOptions}
          placeholder="All Employees"
          searchPlaceholder="Search name, ID, department…"
          icon="👥"
          dark={dark}
          cardBg={cardBg}
          textPrimary={textPrimary}
          textMuted={textMuted}
          border={border}
        />
      </div>

      {/* STATUS BREAKDOWN & FILTER PILLS */}
      {filteredData.length > 0 && (
        <div style={{ padding: '0 16px 10px' }}>
          <div
            style={{
              display: 'flex',
              gap: '6px',
              overflowX: 'auto',
              paddingBottom: '4px',
            }}
          >
            {[
              { code: 'ALL', label: `All (${filteredData.length})`, color: '#16A34A' },
              { code: 'P', label: `P: ${statusSummary.P}`, color: '#16A34A' },
              { code: 'D', label: `D: ${statusSummary.D}`, color: '#F59E0B' },
              { code: 'B', label: `B: ${statusSummary.B}`, color: '#DC2626' },
              { code: 'A', label: `A: ${statusSummary.A}`, color: '#EF4444' },
              { code: 'L', label: `L: ${statusSummary.L}`, color: '#3B82F6' },
              { code: 'F', label: `F: ${statusSummary.F}`, color: '#F97316' },
              {
                code: 'SCREENSHOT',
                label: `📸 ${statusSummary.SCREENSHOT}`,
                color: '#0EA5E9',
              },
            ]
              .filter(
                (p) =>
                  p.code === 'ALL' ||
                  (p.code === 'SCREENSHOT'
                    ? statusSummary.SCREENSHOT > 0
                    : statusSummary[p.code] > 0)
              )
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

      {/* RESULTS COUNT */}
      <div
        style={{
          padding: '0 16px 8px',
          fontSize: '11px',
          color: textMuted,
          fontWeight: 600,
        }}
      >
        {displayedData.length}{' '}
        {displayedData.length === 1 ? 'record' : 'records'} found
      </div>

      {/* LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        {displayedData.length === 0 ? (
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
            <div style={{ fontSize: '48px', marginBottom: '12px' }}>📋</div>
            <p
              style={{
                fontSize: '14px',
                fontWeight: 800,
                color: textSecondary,
                margin: 0,
              }}
            >
              No attendance records found
            </p>
            <p
              style={{
                fontSize: '11px',
                color: textMuted,
                marginTop: '6px',
                margin: 0,
                fontWeight: 500,
              }}
            >
              Try adjusting your filters
            </p>
          </div>
        ) : (
          displayedData.map((item, idx) => {
            const statusColor = getStatusColor(item.status, theme);
            const statusLabel = getStatusLabel(item.status);
            const projects = getProjects(item);

            const stableKey =
              item.id || `${item.employee_id}_${item.attendance_date}_${idx}`;

            return (
              <div
                key={stableKey}
                onClick={() => handleCardClick(item)}
                style={{
                  marginBottom: '10px',
                  padding: '14px',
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
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '4px',
                      }}
                    >
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #16A34A, #15803D)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '13px',
                          fontWeight: 800,
                          color: '#FFFFFF',
                          flexShrink: 0,
                          boxShadow: '0 3px 8px rgba(22, 163, 74, 0.25)',
                        }}
                      >
                        {item.employee?.name?.charAt(0).toUpperCase() || '?'}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '13px',
                            fontWeight: 800,
                            color: textPrimary,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.employee?.name || 'Employee'}
                        </div>
                        <div
                          style={{
                            fontSize: '10px',
                            color: textMuted,
                            fontWeight: 600,
                          }}
                        >
                          {item.employee?.employee_id || 'N/A'}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        fontSize: '11px',
                        color: textSecondary,
                        marginTop: '6px',
                        display: 'flex',
                        gap: '10px',
                        flexWrap: 'wrap',
                        fontWeight: 500,
                      }}
                    >
                      <span>📅 {formatDate(item.attendance_date)}</span>
                      {item.reporting_location && (
                        <span>📍 {item.reporting_location}</span>
                      )}
                    </div>

                    <div
                      style={{
                        marginTop: '8px',
                        display: 'flex',
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '9px',
                          background: dark
                            ? 'rgba(22, 163, 74, 0.14)'
                            : '#F0FDF4',
                          color: '#16A34A',
                          padding: '3px 8px',
                          borderRadius: '7px',
                          fontWeight: 800,
                          border: '1px solid rgba(22, 163, 74, 0.3)',
                        }}
                      >
                        ✓ {formatFlexTime(item.check_in_time)}
                      </span>
                      <span
                        style={{
                          fontSize: '9px',
                          background: dark
                            ? 'rgba(239,68,68,0.12)'
                            : THEME.redSoft,
                          color: THEME.red,
                          padding: '3px 8px',
                          borderRadius: '7px',
                          fontWeight: 800,
                          border: `1px solid ${THEME.red}30`,
                        }}
                      >
                        ↑ {formatFlexTime(item.check_out_time)}
                      </span>
                      {item.working_hours != null && (
                        <span
                          style={{
                            fontSize: '9px',
                            background: dark
                              ? 'rgba(59,130,246,0.12)'
                              : THEME.blueSoft,
                            color: THEME.blue,
                            padding: '3px 8px',
                            borderRadius: '7px',
                            fontWeight: 800,
                            border: `1px solid ${THEME.blue}30`,
                          }}
                        >
                          ⏱ {item.working_hours}h
                        </span>
                      )}
                    </div>

                    {projects.length > 0 && (
                      <div
                        style={{
                          marginTop: '8px',
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '5px',
                        }}
                      >
                        {projects.slice(0, 2).map((p, i) => (
                          <span
                            key={i}
                            style={{
                              fontSize: '9px',
                              background: dark
                                ? 'rgba(22, 163, 74, 0.12)'
                                : '#F0FDF4',
                              padding: '3px 8px',
                              borderRadius: '7px',
                              color: dark ? '#4ADE80' : '#15803D',
                              fontWeight: 700,
                              border: '1px solid rgba(22, 163, 74, 0.25)',
                            }}
                          >
                            📌 {p.name}
                          </span>
                        ))}
                        {projects.length > 2 && (
                          <span
                            style={{
                              fontSize: '9px',
                              color: textMuted,
                              fontWeight: 700,
                              alignSelf: 'center',
                            }}
                          >
                            +{projects.length - 2}
                          </span>
                        )}
                      </div>
                    )}

                    {item.timeline_screenshot_url && (
                      <div
                        style={{
                          marginTop: '8px',
                          display: 'inline-block',
                          fontSize: '9px',
                          background: 'rgba(14, 165, 233, 0.12)',
                          color: '#0EA5E9',
                          padding: '3px 8px',
                          borderRadius: '7px',
                          fontWeight: 800,
                          border: '1px solid rgba(14, 165, 233, 0.3)',
                        }}
                      >
                        📸 Screenshot
                      </div>
                    )}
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
                      marginLeft: '8px',
                      letterSpacing: '0.3px',
                    }}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DETAIL MODAL */}
      {showDetailModal && selectedRecord && (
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
          onClick={() => setShowDetailModal(false)}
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
                  }}
                >
                  📋 Details
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: textSecondary,
                    marginTop: '2px',
                    fontWeight: 600,
                  }}
                >
                  {selectedRecord.employee?.name} ·{' '}
                  {selectedRecord.employee?.employee_id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                aria-label="Close"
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

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                marginBottom: '14px',
              }}
            >
              <DetailBox
                label="Date"
                value={formatDate(selectedRecord.attendance_date)}
                dark={dark}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
              <DetailBox
                label="Status"
                value={getStatusLabel(selectedRecord.status)}
                valueColor={getStatusColor(selectedRecord.status, theme)}
                dark={dark}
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
                label="Check In"
                value={formatFlexTime(selectedRecord.check_in_time)}
                valueColor="#16A34A"
                dark={dark}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
              <DetailBox
                label="Check Out"
                value={formatFlexTime(selectedRecord.check_out_time)}
                valueColor={THEME.red}
                dark={dark}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />
              <DetailBox
                label="Hours"
                value={`${selectedRecord.working_hours || 0}h`}
                valueColor={THEME.blue}
                dark={dark}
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
                  📋 Projects
                </div>
                {getProjects(selectedRecord).map((p, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '10px 12px',
                      background: cardBg,
                      borderRadius: '10px',
                      marginBottom:
                        i < getProjects(selectedRecord).length - 1 ? '6px' : 0,
                      border: `1px solid ${border}`,
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 800,
                        color: textPrimary,
                        fontSize: '12px',
                      }}
                    >
                      📌 {p.name}
                    </div>
                    {p.details && (
                      <div
                        style={{
                          fontSize: '11px',
                          color: textSecondary,
                          marginTop: '3px',
                          lineHeight: 1.4,
                        }}
                      >
                        {p.details}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {selectedRecord.timeline_screenshot_url && (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '14px',
                  background: surfaceBg,
                  borderRadius: THEME.radiusMd,
                  border: '1px solid rgba(22, 163, 74, 0.35)',
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 800,
                    color: '#16A34A',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    marginBottom: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>📸 Google Timeline Screenshot</span>
                  <button
                    type="button"
                    onClick={() => setShowScreenshotModal(true)}
                    style={{
                      padding: '3px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(22, 163, 74, 0.35)',
                      background: 'rgba(22, 163, 74, 0.12)',
                      color: '#16A34A',
                      fontSize: '9px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                      letterSpacing: '0.2px',
                    }}
                  >
                    🔍 View Full
                  </button>
                </div>
                <img
                  src={selectedRecord.timeline_screenshot_url}
                  alt="Timeline screenshot"
                  onClick={() => setShowScreenshotModal(true)}
                  style={{
                    width: '100%',
                    maxHeight: '200px',
                    objectFit: 'cover',
                    borderRadius: '10px',
                    border: `1px solid ${border}`,
                    cursor: 'zoom-in',
                  }}
                />
              </div>
            )}

            {hasRouteData(selectedRecord, recordPingCount) ? (
              <div
                style={{
                  marginBottom: '14px',
                  padding: '14px',
                  background: surfaceBg,
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${THEME.purple}40`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 10 }}
                  >
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        background: THEME.purple + '18',
                        color: THEME.purple,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 16,
                        flexShrink: 0,
                      }}
                    >
                      📍
                    </div>
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 800,
                          color: textPrimary,
                        }}
                      >
                        Location Timeline
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: textMuted,
                          fontWeight: 600,
                          marginTop: 2,
                        }}
                      >
                        {recordPingCount > 0
                          ? `${recordPingCount} ping${
                              recordPingCount === 1 ? '' : 's'
                            } recorded`
                          : 'Check-in/out route available'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleViewTimeline}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '10px',
                      border: 'none',
                      background: `linear-gradient(135deg, ${THEME.purple}, #6D28D9)`,
                      color: '#FFFFFF',
                      fontSize: 11,
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                      letterSpacing: '0.3px',
                      boxShadow: '0 4px 12px rgba(139,92,246,0.35)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    View Route →
                  </button>
                </div>
              </div>
            ) : null}

            {selectedRecord.remarks && (
              <div
                style={{
                  marginBottom: '14px',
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
                  📝 Remarks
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

            <button
              type="button"
              onClick={() => setShowDetailModal(false)}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '13px',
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

      {/* FULL SCREENSHOT VIEWER */}
      {showScreenshotModal && selectedRecord?.timeline_screenshot_url && (
        <div
          onClick={() => setShowScreenshotModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.85)',
            backdropFilter: 'blur(8px)',
            zIndex: 1800,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '20px',
              maxWidth: '520px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.6)',
              fontFamily: THEME.font,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
                paddingBottom: 12,
                borderBottom: `1px solid ${border}`,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: textPrimary,
                  }}
                >
                  📸 Timeline Screenshot
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: textMuted,
                    fontWeight: 600,
                    marginTop: 2,
                  }}
                >
                  {selectedRecord.employee?.name || 'Employee'} ·{' '}
                  {formatDate(selectedRecord.attendance_date)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowScreenshotModal(false)}
                aria-label="Close"
                style={{
                  fontSize: 22,
                  color: textMuted,
                  background: 'none',
                  border: 'none',
                  padding: 4,
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            <img
              src={selectedRecord.timeline_screenshot_url}
              alt="Timeline screenshot"
              style={{
                width: '100%',
                borderRadius: 12,
                border: `1px solid ${border}`,
                display: 'block',
              }}
            />

            <a
              href={selectedRecord.timeline_screenshot_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'block',
                textAlign: 'center',
                marginTop: 12,
                fontSize: 11,
                fontWeight: 700,
                color: '#16A34A',
                textDecoration: 'none',
              }}
            >
              🔗 Open original in new tab
            </a>

            <button
              type="button"
              onClick={() => setShowScreenshotModal(false)}
              style={{
                width: '100%',
                padding: 13,
                marginTop: 14,
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: 14,
                cursor: 'pointer',
                fontFamily: THEME.font,
                letterSpacing: 0.3,
                boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* LOCATION TIMELINE MODAL */}
      {showTimelineModal && selectedRecord && (
        <div
          onClick={() => setShowTimelineModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.78)',
            backdropFilter: 'blur(8px)',
            zIndex: 1900,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '20px',
              maxWidth: '480px',
              width: '100%',
              maxHeight: '92vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.6)',
              fontFamily: THEME.font,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: 14,
                paddingBottom: 12,
                borderBottom: `1px solid ${border}`,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    color: textPrimary,
                  }}
                >
                  📍 Location Timeline
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: textMuted,
                    fontWeight: 600,
                    marginTop: 2,
                  }}
                >
                  {selectedRecord.employee?.name || 'Employee'} ·{' '}
                  {formatDate(selectedRecord.attendance_date)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTimelineModal(false)}
                aria-label="Close"
                style={{
                  fontSize: 22,
                  color: textMuted,
                  background: 'none',
                  border: 'none',
                  padding: 4,
                  cursor: 'pointer',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </div>

            {timelineLoading ? (
              <div
                style={{
                  padding: '40px 20px',
                  textAlign: 'center',
                  color: textSecondary,
                  fontSize: 12,
                }}
              >
                Loading route…
              </div>
            ) : timelinePings.length === 0 ? (
              <div
                style={{
                  padding: '40px 20px',
                  textAlign: 'center',
                  color: textMuted,
                  fontSize: 12,
                }}
              >
                📍 No location data available for this day
              </div>
            ) : (
              <>
                <div style={{ marginBottom: 14 }}>
                  <LiveMapPreview
                    route={timelinePings}
                    height={240}
                    onPing={null}
                  />
                </div>

                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    color: textMuted,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    marginBottom: 10,
                  }}
                >
                  Route Events
                </div>

                <div style={{ marginBottom: 16 }}>
                  {timelinePings.map((e, i) => {
                    const isCheckin = e.type === 'checkin';
                    const isCheckout = e.type === 'checkout';
                    const isEndpoint = isCheckin || isCheckout;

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

                    const timeDisplay = fmtTimeOnly(new Date(e.time));
                    const showTime = timeDisplay !== '—';

                    const isCoordsFallback =
                      e.location_name &&
                      /^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(
                        e.location_name.trim()
                      );

                    return (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          gap: 12,
                          paddingBottom:
                            i < timelinePings.length - 1 ? 14 : 0,
                          position: 'relative',
                        }}
                      >
                        {i < timelinePings.length - 1 && (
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
                            {showTime ? (
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: textMuted,
                                }}
                              >
                                {timeDisplay}
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: textMuted,
                                  fontStyle: 'italic',
                                }}
                              >
                                time unavailable
                              </span>
                            )}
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
                              {isCoordsFallback && isEndpoint && (
                                <span
                                  style={{
                                    display: 'inline-block',
                                    marginLeft: 6,
                                    fontSize: 9,
                                    fontWeight: 800,
                                    padding: '1px 6px',
                                    borderRadius: 4,
                                    background: THEME.amber + '18',
                                    color: '#B45309',
                                    border: `1px solid ${THEME.amber}40`,
                                  }}
                                >
                                  GPS only
                                </span>
                              )}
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
              </>
            )}

            <button
              type="button"
              onClick={() => setShowTimelineModal(false)}
              style={{
                width: '100%',
                padding: 13,
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: `linear-gradient(135deg, ${THEME.purple}, #6D28D9)`,
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: 14,
                cursor: 'pointer',
                fontFamily: THEME.font,
                letterSpacing: 0.3,
                boxShadow: '0 4px 14px rgba(139,92,246,0.4)',
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* DOWNLOAD REPORT MODAL */}
      {showDownloadModal && (
        <div
          onClick={() => !downloading && setShowDownloadModal(false)}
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
              maxWidth: '420px',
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
                alignItems: 'center',
                marginBottom: '18px',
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
                  }}
                >
                  ⬇ Download Report
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: textMuted,
                    fontWeight: 600,
                    marginTop: '2px',
                  }}
                >
                  Choose filters → export CSV
                </div>
              </div>
              <button
                type="button"
                onClick={() => !downloading && setShowDownloadModal(false)}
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
                Year
              </label>
              <select
                value={dlYear}
                onChange={(e) => setDlYear(parseInt(e.target.value, 10))}
                style={{
                  width: '100%',
                  padding: '11px 12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: surfaceBg,
                  color: textPrimary,
                  fontSize: '13px',
                  fontWeight: 600,
                  outline: 'none',
                  fontFamily: THEME.font,
                  cursor: 'pointer',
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
                Month
              </label>
              <select
                value={dlMonth}
                onChange={(e) =>
                  setDlMonth(
                    e.target.value === 'all'
                      ? 'all'
                      : parseInt(e.target.value, 10)
                  )
                }
                style={{
                  width: '100%',
                  padding: '11px 12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: surfaceBg,
                  color: textPrimary,
                  fontSize: '13px',
                  fontWeight: 600,
                  outline: 'none',
                  fontFamily: THEME.font,
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                }}
              >
                <option value="all">📅 Full Year</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {getMonthName(m)}
                  </option>
                ))}
              </select>
            </div>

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
                  Company
                </label>
                <select
                  value={dlCompany}
                  onChange={(e) => setDlCompany(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: THEME.radiusMd,
                    border: `1px solid ${border}`,
                    background: surfaceBg,
                    color: textPrimary,
                    fontSize: '13px',
                    fontWeight: 600,
                    outline: 'none',
                    fontFamily: THEME.font,
                    cursor: 'pointer',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="all">🏛️ All Companies</option>
                  {companies.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {designations.length > 0 && (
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
                  Designation
                </label>
                <select
                  value={dlDesignation}
                  onChange={(e) => setDlDesignation(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: THEME.radiusMd,
                    border: `1px solid ${border}`,
                    background: surfaceBg,
                    color: textPrimary,
                    fontSize: '13px',
                    fontWeight: 600,
                    outline: 'none',
                    fontFamily: THEME.font,
                    cursor: 'pointer',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="all">💼 All Designations</option>
                  {designations.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ marginBottom: '18px' }}>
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
                Employee
              </label>
              <select
                value={dlEmployee}
                onChange={(e) => setDlEmployee(e.target.value)}
                style={{
                  width: '100%',
                  padding: '11px 12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: surfaceBg,
                  color: textPrimary,
                  fontSize: '13px',
                  fontWeight: 600,
                  outline: 'none',
                  fontFamily: THEME.font,
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                }}
              >
                <option value="all">👥 All Employees</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.employee_id})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleDownloadReport}
              disabled={downloading}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background: downloading
                  ? '#64748B'
                  : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '14px',
                cursor: downloading ? 'wait' : 'pointer',
                boxShadow: downloading
                  ? 'none'
                  : '0 4px 14px rgba(22, 163, 74, 0.35)',
                fontFamily: THEME.font,
                letterSpacing: '0.3px',
              }}
            >
              {downloading ? '⏳ Generating...' : '⬇ Download CSV'}
            </button>

            <div
              style={{
                fontSize: '10px',
                color: textMuted,
                textAlign: 'center',
                marginTop: '10px',
                fontWeight: 500,
              }}
            >
              Opens directly in Google Sheets, Excel, or Numbers
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

// ============================================
// DETAIL BOX
// ============================================
const DetailBox = ({
  label,
  value,
  valueColor,
  textPrimary,
  textMuted,
  border,
}) => (
  <div
    style={{
      background: 'rgba(148, 163, 184, 0.06)',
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
        fontWeight: 800,
        color: valueColor || textPrimary,
      }}
    >
      {value}
    </div>
  </div>
);

export default AdminAttendanceHistory;