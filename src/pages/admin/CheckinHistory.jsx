// src/pages/admin/CheckinHistory.jsx
//
// Vision Earth HRMS — Executive Check-In/Out History
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing Supabase queries, attendance join, screenshot & timeline modals, Maps links & CSV export preserved untouched
// ✅ Instant Employee/Address Search Bar + Clickable Status Filter Cards & Pills (Total / In / Out / Late / Forgotten / Screenshot)
// ✅ Quick Prev/Next Day arrows (‹ / ›) + One-tap Quick CSV export of visible rows + full multi-filter Download Report modal

import React, { useState, useEffect, useRef, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import {
  getTodayIST,
  formatDate,
  formatTime,
  getMonthName,
} from '../../utils/helpers';
import { addDaysIST } from '../../utils/timeUtils';
import { buildCSV, downloadCSV, timestamp } from '../../utils/csvExport';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import LocationTimeline from '../../components/LocationTimeline';

// ============================================
// SPECIFIC COLUMNS (avoid SELECT *)
// ============================================
const CHECKIN_COLUMNS =
  'id, employee_id, check_in_time, check_out_time, check_in_address, check_out_address, check_in_gps, check_out_gps, working_hours, status, forgotten_checkout';

export const AdminCheckinHistory = () => {
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  const [loading, setLoading] = useState(true);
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
  const [filteredCheckins, setFilteredCheckins] = useState([]);
  const [filterDate, setFilterDate] = useState('');
  const [viewMode, setViewMode] = useState('today');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [stats, setStats] = useState({
    total: 0,
    checkedIn: 0,
    checkedOut: 0,
    late: 0,
  });

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showDayTimeline, setShowDayTimeline] = useState(false);
  const [showScreenshotModal, setShowScreenshotModal] = useState(false);

  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [dlYear, setDlYear] = useState(_istYear);
  const [dlMonth, setDlMonth] = useState('all');
  const [dlCompany, setDlCompany] = useState('all');
  const [dlDesignation, setDlDesignation] = useState('all');
  const [dlEmployee, setDlEmployee] = useState('all');
  const [employees, setEmployees] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [designations, setDesignations] = useState([]);

  const dateInputRef = useRef(null);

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
  // HELPER: normalize a date to "YYYY-MM-DD" IST
  // ============================================
  const toISTDateString = (value) => {
    if (!value) return null;
    try {
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
        if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
      }
      const d = new Date(value);
      if (isNaN(d.getTime())) return null;
      return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    } catch {
      return null;
    }
  };

  // ============================================
  // FETCH — with attendance join
  // ============================================
  const fetchCheckinHistory = async (startDate, endDate) => {
    try {
      setLoading(true);

      let query = supabase
        .from('check_in_out')
        .select(CHECKIN_COLUMNS)
        .order('check_in_time', { ascending: false });

      if (startDate && endDate) {
        query = query
          .gte('check_in_time', startDate)
          .lte('check_in_time', endDate);
      }

      const { data: checkinData, error: checkinError } = await query;
      if (checkinError) throw checkinError;

      const { data: empData, error: empError } = await supabase
        .from('employees')
        .select(
          'id, name, employee_id, email, department, company, designation'
        );

      if (empError) throw empError;

      setEmployees(empData || []);
      setCompanies([
        ...new Set((empData || []).map((e) => e.company).filter(Boolean)),
      ]);
      setDesignations([
        ...new Set(
          (empData || [])
            .map((e) => e.designation || e.department)
            .filter(Boolean)
        ),
      ]);

      let attQuery = supabase
        .from('attendance')
        .select(
          'employee_id, attendance_date, timeline_screenshot_url, timeline_screenshot_required'
        );

      if (startDate && endDate) {
        const startDay = toISTDateString(startDate);
        const endDay = toISTDateString(endDate);
        if (startDay && endDay) {
          attQuery = attQuery
            .gte('attendance_date', startDay)
            .lte('attendance_date', endDay);
        }
      }

      const { data: attData, error: attError } = await attQuery;
      if (attError) console.warn('Attendance fetch warning:', attError.message);

      const combinedData =
        checkinData?.map((item) => {
          const emp = empData?.find((e) => e.id === item.employee_id) || null;
          const istDay = toISTDateString(item.check_in_time);

          const att = (attData || []).find((a) => {
            if (a.employee_id !== item.employee_id) return false;
            const attDay = toISTDateString(a.attendance_date);
            return attDay && istDay && attDay === istDay;
          });

          return {
            ...item,
            employee: emp,
            timeline_screenshot_url: att?.timeline_screenshot_url || null,
            timeline_screenshot_required:
              att?.timeline_screenshot_required || false,
          };
        }) || [];

      setFilteredCheckins(combinedData);

      const total = combinedData?.length || 0;
      const checkedIn =
        combinedData?.filter((c) => c.status === 'Checked In').length || 0;
      const checkedOut =
        combinedData?.filter(
          (c) => c.status === 'Checked Out' || c.status === 'Checked Out (Late)'
        ).length || 0;
      const late =
        combinedData?.filter((c) => c.status === 'Checked Out (Late)').length ||
        0;

      setStats({ total, checkedIn, checkedOut, late });
    } catch (error) {
      console.error('Error fetching check-in history:', error);
      toast.error('Failed to load check-in history');
    } finally {
      setLoading(false);
    }
  };

  const loadTodayData = () => {
    const today = getTodayIST();
    const startDate = new Date(`${today}T00:00:00+05:30`).toISOString();
    const endDate = new Date(`${today}T23:59:59.999+05:30`).toISOString();
    setViewMode('today');
    setStatusFilter('all');
    setFilterDate('');
    fetchCheckinHistory(startDate, endDate);
  };

  const loadMonthData = () => {
    const mm = String(month).padStart(2, '0');
    const lastDay = new Date(year, month, 0).getDate();
    const dd = String(lastDay).padStart(2, '0');
    const startDate = new Date(
      `${year}-${mm}-01T00:00:00+05:30`
    ).toISOString();
    const endDate = new Date(
      `${year}-${mm}-${dd}T23:59:59.999+05:30`
    ).toISOString();
    setViewMode('month');
    setStatusFilter('all');
    setFilterDate('');
    fetchCheckinHistory(startDate, endDate);
  };

  const loadCustomDate = () => {
    if (!filterDate) {
      toast.error('Please select a date');
      return;
    }
    const startDate = new Date(`${filterDate}T00:00:00+05:30`).toISOString();
    const endDate = new Date(
      `${filterDate}T23:59:59.999+05:30`
    ).toISOString();
    setViewMode('custom');
    setStatusFilter('all');
    fetchCheckinHistory(startDate, endDate);
  };

  const handleStepDate = (delta) => {
    const base = filterDate || getTodayIST();
    const nextDate = addDaysIST(base, delta);
    if (!nextDate) return;
    setFilterDate(nextDate);
    setViewMode('custom');
    setStatusFilter('all');
    const startDate = new Date(`${nextDate}T00:00:00+05:30`).toISOString();
    const endDate = new Date(`${nextDate}T23:59:59.999+05:30`).toISOString();
    fetchCheckinHistory(startDate, endDate);
  };

  const loadAllData = () => {
    setViewMode('all');
    setStatusFilter('all');
    setFilterDate('');
    fetchCheckinHistory(null, null);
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

  useEffect(() => {
    loadTodayData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (viewMode === 'month') {
      loadMonthData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, year]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (showScreenshotModal) {
          setShowScreenshotModal(false);
        } else if (showDayTimeline) {
          setShowDayTimeline(false);
        } else if (selectedRecord) {
          setSelectedRecord(null);
        } else if (showDownloadModal && !downloading) {
          setShowDownloadModal(false);
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [
    selectedRecord,
    showDayTimeline,
    showScreenshotModal,
    showDownloadModal,
    downloading,
  ]);

  // ============================================
  // CLIENT-SIDE SEARCH & STATUS FILTERING
  // ============================================
  const forgottenCount = useMemo(
    () => filteredCheckins.filter((c) => !!c.forgotten_checkout).length,
    [filteredCheckins]
  );

  const screenshotCount = useMemo(
    () => filteredCheckins.filter((c) => !!c.timeline_screenshot_url).length,
    [filteredCheckins]
  );

  const displayedCheckins = useMemo(() => {
    let base = filteredCheckins;

    if (statusFilter === 'in') {
      base = base.filter((c) => c.status === 'Checked In');
    } else if (statusFilter === 'out') {
      base = base.filter(
        (c) => c.status === 'Checked Out' || c.status === 'Checked Out (Late)'
      );
    } else if (statusFilter === 'late') {
      base = base.filter((c) => c.status === 'Checked Out (Late)');
    } else if (statusFilter === 'forgotten') {
      base = base.filter((c) => !!c.forgotten_checkout);
    } else if (statusFilter === 'screenshot') {
      base = base.filter((c) => !!c.timeline_screenshot_url);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;

    return base.filter((c) => {
      const empName = (c.employee?.name || '').toLowerCase();
      const empId = (c.employee?.employee_id || '').toLowerCase();
      const dept = (c.employee?.department || '').toLowerCase();
      const inAddr = (c.check_in_address || '').toLowerCase();
      const outAddr = (c.check_out_address || '').toLowerCase();
      return (
        empName.includes(q) ||
        empId.includes(q) ||
        dept.includes(q) ||
        inAddr.includes(q) ||
        outAddr.includes(q)
      );
    });
  }, [filteredCheckins, statusFilter, searchQuery]);

  // ============================================
  // QUICK CSV EXPORT OF VISIBLE RECORDS
  // ============================================
  const handleQuickExportVisible = () => {
    if (displayedCheckins.length === 0) {
      toast.error('No visible records to export');
      return;
    }

    const rows = displayedCheckins.map((c) => {
      const checkInIST = c.check_in_time
        ? new Date(c.check_in_time).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
          })
        : '';
      const checkOutIST = c.check_out_time
        ? new Date(c.check_out_time).toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
          })
        : '';
      const istDate = c.check_in_time
        ? new Date(c.check_in_time).toLocaleDateString('en-CA', {
            timeZone: 'Asia/Kolkata',
          })
        : '';
      const [y, m, d] = istDate ? istDate.split('-') : ['', '', ''];
      const displayDate = y && m && d ? `${d}-${m}-${y}` : '';

      return {
        employee_name: c.employee?.name || '',
        employee_id: c.employee?.employee_id || '',
        date: displayDate,
        status: c.status || '',
        check_in_time: checkInIST,
        check_in_address: c.check_in_address || '',
        check_out_time: checkOutIST,
        check_out_address: c.check_out_address || '',
        working_hours: c.working_hours ?? '',
        forgotten_checkout: c.forgotten_checkout ? 'Yes' : 'No',
      };
    });

    const columns = [
      { key: 'employee_name', label: 'Employee Name' },
      { key: 'employee_id', label: 'Employee ID' },
      { key: 'date', label: 'Date' },
      { key: 'status', label: 'Status' },
      { key: 'check_in_time', label: 'Check In Time' },
      { key: 'check_in_address', label: 'Check In Address' },
      { key: 'check_out_time', label: 'Check Out Time' },
      { key: 'check_out_address', label: 'Check Out Address' },
      { key: 'working_hours', label: 'Working Hours' },
      { key: 'forgotten_checkout', label: 'Forgotten Checkout' },
    ];

    const csv = buildCSV(rows, columns, {
      textColumns: ['date', 'check_in_time', 'check_out_time'],
    });
    downloadCSV(`checkin-view-${timestamp()}.csv`, csv);
    toast.success(`Exported ${rows.length} visible record(s)`);
  };

  // ============================================
  // DOWNLOAD REPORT
  // ============================================
  const handleDownloadReport = async () => {
    try {
      setDownloading(true);

      let startDate = null;
      let endDate = null;

      if (dlMonth === 'all') {
        startDate = new Date(`${dlYear}-01-01T00:00:00+05:30`).toISOString();
        endDate = new Date(
          `${dlYear}-12-31T23:59:59.999+05:30`
        ).toISOString();
      } else {
        const mm = String(dlMonth).padStart(2, '0');
        const lastDay = new Date(dlYear, dlMonth, 0).getDate();
        startDate = new Date(
          `${dlYear}-${mm}-01T00:00:00+05:30`
        ).toISOString();
        endDate = new Date(
          `${dlYear}-${mm}-${String(lastDay).padStart(
            2,
            '0'
          )}T23:59:59.999+05:30`
        ).toISOString();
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

      const { data: checkinData, error: chErr } = await supabase
        .from('check_in_out')
        .select(CHECKIN_COLUMNS)
        .gte('check_in_time', startDate)
        .lte('check_in_time', endDate)
        .in('employee_id', empIds)
        .order('check_in_time', { ascending: false });

      if (chErr) throw chErr;

      const rows = (checkinData || []).map((c) => {
        const emp = empData.find((e) => e.id === c.employee_id) || {};

        const checkInIST = c.check_in_time
          ? new Date(c.check_in_time).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
            })
          : '';
        const checkOutIST = c.check_out_time
          ? new Date(c.check_out_time).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
            })
          : '';

        const istDate = c.check_in_time
          ? new Date(c.check_in_time).toLocaleDateString('en-CA', {
              timeZone: 'Asia/Kolkata',
            })
          : '';
        const [y, m, d] = istDate ? istDate.split('-') : ['', '', ''];
        const displayDate = y && m && d ? `${d}-${m}-${y}` : '';

        return {
          employee_name: emp.name || '',
          employee_id: emp.employee_id || '',
          company: emp.company || '',
          designation: emp.designation || emp.department || '',
          date: displayDate,
          status: c.status || '',
          check_in_time: checkInIST,
          check_in_address: c.check_in_address || '',
          check_in_gps: c.check_in_gps || '',
          check_out_time: checkOutIST,
          check_out_address: c.check_out_address || '',
          check_out_gps: c.check_out_gps || '',
          working_hours: c.working_hours ?? '',
          forgotten_checkout: c.forgotten_checkout ? 'Yes' : 'No',
        };
      });

      if (rows.length === 0) {
        toast.error('No records found for the selected filters');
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
        { key: 'check_in_time', label: 'Check In Time' },
        { key: 'check_in_address', label: 'Check In Address' },
        { key: 'check_in_gps', label: 'Check In GPS' },
        { key: 'check_out_time', label: 'Check Out Time' },
        { key: 'check_out_address', label: 'Check Out Address' },
        { key: 'check_out_gps', label: 'Check Out GPS' },
        { key: 'working_hours', label: 'Working Hours' },
        { key: 'forgotten_checkout', label: 'Forgotten Checkout' },
      ];

      const csv = buildCSV(rows, columns, {
        textColumns: ['date', 'check_in_time', 'check_out_time'],
      });

      const filename = `checkin-report-${dlYear}${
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

  const getTodayStr = () => {
    return new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  };

  const handleScreenshotClick = (item) => {
    const hasScreenshot = !!item.timeline_screenshot_url;
    const wasRequired = !!item.timeline_screenshot_required;

    if (hasScreenshot) {
      setShowScreenshotModal(true);
      return;
    }

    if (wasRequired) {
      toast.error(
        '⚠️ Screenshot was REQUIRED (fewer than 2 pings) but not uploaded',
        { duration: 4000 }
      );
    } else {
      toast(
        '📌 Screenshot not uploaded — route was recorded via location pings (optional)',
        { icon: 'ℹ️', duration: 4000 }
      );
    }
  };

  // ============================================
  // MODAL
  // ============================================
  const renderModal = () => {
    if (!selectedRecord) return null;

    const item = selectedRecord;
    const statusColor =
      item.status === 'Checked In'
        ? '#16A34A'
        : item.status === 'Checked Out (Late)'
        ? THEME.amber
        : THEME.purple;

    const checkInDate = item.check_in_time ? new Date(item.check_in_time) : null;
    const checkOutDate = item.check_out_time
      ? new Date(item.check_out_time)
      : null;

    const attendanceDateStr = checkInDate
      ? checkInDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : null;

    const openInMaps = (q) => {
      if (!q) return;
      const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        q
      )}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    };

    const hasScreenshot = !!item.timeline_screenshot_url;
    const wasRequired = !!item.timeline_screenshot_required;

    const screenshotBtnColors = hasScreenshot
      ? {
          bg: 'rgba(22, 163, 74, 0.12)',
          border: 'rgba(22, 163, 74, 0.35)',
          color: '#16A34A',
          icon: '📸',
          label: 'Screenshot',
        }
      : wasRequired
      ? {
          bg: dark ? 'rgba(239,68,68,0.08)' : THEME.redSoft,
          border: THEME.red + '30',
          color: THEME.red,
          icon: '🔒',
          label: 'Screenshot',
        }
      : {
          bg: dark ? 'rgba(148,163,184,0.08)' : '#F1F5F9',
          border: border,
          color: textMuted,
          icon: '🔒',
          label: 'Screenshot',
        };

    return (
      <div
        onClick={() => setSelectedRecord(null)}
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
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            background: cardBg,
            borderRadius: THEME.radiusXl,
            padding: '22px',
            maxWidth: '420px',
            width: '100%',
            maxHeight: '85vh',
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
              paddingBottom: '14px',
              borderBottom: `1px solid ${border}`,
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
                  width: '44px',
                  height: '44px',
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
                {item.employee?.name?.charAt(0).toUpperCase() || '?'}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: textPrimary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.employee?.name || 'Unknown'}
                </div>
                <div
                  style={{
                    fontSize: '10px',
                    color: textMuted,
                    fontWeight: 600,
                    marginTop: '2px',
                  }}
                >
                  {item.employee?.employee_id} · {formatDate(checkInDate)}
                </div>
              </div>
            </div>

            <button
              onClick={() => setSelectedRecord(null)}
              style={{
                fontSize: '22px',
                color: textMuted,
                cursor: 'pointer',
                background: 'none',
                border: 'none',
                padding: '4px',
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          </div>

          <div
            style={{
              marginBottom: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                padding: '5px 12px',
                borderRadius: THEME.radiusPill,
                fontSize: '11px',
                fontWeight: 800,
                backgroundColor: statusColor + '18',
                color: statusColor,
                border: `1px solid ${statusColor}30`,
                display: 'inline-block',
              }}
            >
              {item.status || 'Checked In'}
            </span>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {attendanceDateStr && (
                <button
                  type="button"
                  onClick={() => setShowDayTimeline(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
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
                  <span style={{ fontSize: 13 }}>📅</span>
                  Timeline
                </button>
              )}

              <button
                type="button"
                onClick={() => handleScreenshotClick(item)}
                title={
                  hasScreenshot
                    ? 'View uploaded screenshot'
                    : wasRequired
                    ? 'Screenshot was required but not uploaded'
                    : 'Screenshot not uploaded (optional)'
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '6px 12px',
                  borderRadius: THEME.radiusPill,
                  border: `1px solid ${screenshotBtnColors.border}`,
                  background: screenshotBtnColors.bg,
                  color: screenshotBtnColors.color,
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: hasScreenshot ? 'pointer' : 'not-allowed',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                  opacity: hasScreenshot ? 1 : 0.85,
                }}
              >
                <span style={{ fontSize: 13 }}>{screenshotBtnColors.icon}</span>
                {screenshotBtnColors.label}
                {hasScreenshot && (
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#16A34A',
                      marginLeft: 2,
                      boxShadow: '0 0 0 3px rgba(22, 163, 74, 0.25)',
                    }}
                  />
                )}
              </button>
            </div>
          </div>

          {/* CHECK IN BLOCK */}
          <div
            style={{
              position: 'relative',
              background: surfaceBg,
              borderRadius: '12px',
              padding: '14px',
              paddingRight: '54px',
              border: `1px solid ${border}`,
              marginBottom: '10px',
              minHeight: '96px',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: '#16A34A',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <span>✓</span> Check In
            </div>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 800,
                color: textPrimary,
                marginBottom: '6px',
              }}
            >
              {checkInDate ? formatTime(checkInDate) : '—'}
            </div>
            {item.check_in_address && (
              <div
                style={{
                  fontSize: '11px',
                  color: textSecondary,
                  lineHeight: 1.5,
                  fontWeight: 500,
                }}
              >
                📍 {item.check_in_address}
              </div>
            )}
            {item.check_in_gps && (
              <div
                style={{
                  fontSize: '10px',
                  color: textMuted,
                  marginTop: '4px',
                  fontWeight: 500,
                  wordBreak: 'break-all',
                }}
              >
                🌐 {item.check_in_gps}
              </div>
            )}

            {(item.check_in_gps || item.check_in_address) && (
              <button
                type="button"
                title="Open in Google Maps"
                onClick={(e) => {
                  e.stopPropagation();
                  openInMaps(item.check_in_gps || item.check_in_address);
                }}
                style={{
                  position: 'absolute',
                  right: '10px',
                  bottom: '10px',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  border: '1px solid rgba(22, 163, 74, 0.35)',
                  background: 'rgba(22, 163, 74, 0.14)',
                  color: '#16A34A',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                  lineHeight: 1,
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

          {/* CHECK OUT BLOCK */}
          <div
            style={{
              position: 'relative',
              background: surfaceBg,
              borderRadius: '12px',
              padding: '14px',
              paddingRight: '54px',
              border: `1px solid ${border}`,
              marginBottom: '10px',
              minHeight: '96px',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 800,
                color: THEME.red,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <span>↑</span> Check Out
            </div>
            <div
              style={{
                fontSize: '20px',
                fontWeight: 800,
                color: textPrimary,
                marginBottom: '6px',
              }}
            >
              {checkOutDate ? formatTime(checkOutDate) : '—'}
            </div>
            {item.check_out_address && (
              <div
                style={{
                  fontSize: '11px',
                  color: textSecondary,
                  lineHeight: 1.5,
                  fontWeight: 500,
                }}
              >
                📍 {item.check_out_address}
              </div>
            )}
            {item.check_out_gps && (
              <div
                style={{
                  fontSize: '10px',
                  color: textMuted,
                  marginTop: '4px',
                  fontWeight: 500,
                  wordBreak: 'break-all',
                }}
              >
                🌐 {item.check_out_gps}
              </div>
            )}

            {(item.check_out_gps || item.check_out_address) && (
              <button
                type="button"
                title="Open in Google Maps"
                onClick={(e) => {
                  e.stopPropagation();
                  openInMaps(item.check_out_gps || item.check_out_address);
                }}
                style={{
                  position: 'absolute',
                  right: '10px',
                  bottom: '10px',
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  border: `1px solid ${THEME.red}40`,
                  background: THEME.red + '15',
                  color: THEME.red,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                  lineHeight: 1,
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

          {/* Working hours */}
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
                  item.working_hours > 8
                    ? '#16A34A'
                    : item.working_hours > 4
                    ? THEME.amber
                    : THEME.red,
              }}
            >
              {item.working_hours ? `${item.working_hours}h` : '—'}
            </div>
          </div>

          {item.forgotten_checkout && (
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

          <button
            onClick={() => setSelectedRecord(null)}
            style={{
              width: '100%',
              padding: '13px',
              marginTop: '6px',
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
  };

  // ============================================
  // FULL SCREENSHOT VIEWER
  // ============================================
  const renderScreenshotModal = () => {
    if (!showScreenshotModal || !selectedRecord?.timeline_screenshot_url)
      return null;

    return (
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
                {formatDate(
                  selectedRecord.check_in_time
                    ? new Date(selectedRecord.check_in_time)
                    : null
                )}
              </div>
            </div>
            <button
              onClick={() => setShowScreenshotModal(false)}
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
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const next = e.currentTarget.nextElementSibling;
              if (next) next.style.display = 'block';
            }}
            style={{
              width: '100%',
              borderRadius: 12,
              border: `1px solid ${border}`,
              display: 'block',
            }}
          />
          <div
            style={{
              display: 'none',
              padding: '24px 16px',
              textAlign: 'center',
              background: dark ? 'rgba(239,68,68,0.08)' : THEME.redSoft,
              border: `1px solid ${THEME.red}40`,
              borderRadius: 12,
              color: THEME.red,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            ⚠️ Could not load image — tap the link below to open original
          </div>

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
    );
  };

  // ============================================
  // DAY TIMELINE MODAL
  // ============================================
  const renderDayTimelineModal = () => {
    if (!showDayTimeline || !selectedRecord) return null;

    const item = selectedRecord;
    const checkInDate = item.check_in_time ? new Date(item.check_in_time) : null;
    const attendanceDateStr = checkInDate
      ? checkInDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : null;

    if (!attendanceDateStr) return null;

    return (
      <div
        onClick={() => setShowDayTimeline(false)}
        style={{
          position: 'fixed',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          background: 'rgba(2, 6, 23, 0.78)',
          backdropFilter: 'blur(8px)',
          zIndex: 1500,
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            background: cardBg,
            borderRadius: THEME.radiusXl,
            padding: '20px',
            maxWidth: '460px',
            width: '100%',
            maxHeight: '88vh',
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
              marginBottom: 16,
              paddingBottom: 12,
              borderBottom: `1px solid ${border}`,
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontSize: '16px',
                  fontWeight: 800,
                  color: textPrimary,
                }}
              >
                📅 Day Timeline
              </div>
              <div
                style={{
                  fontSize: '11px',
                  color: textMuted,
                  fontWeight: 600,
                  marginTop: '2px',
                }}
              >
                {item.employee?.name || 'Unknown'} ·{' '}
                {formatDate(checkInDate)}
              </div>
            </div>
            <button
              onClick={() => setShowDayTimeline(false)}
              style={{
                fontSize: '22px',
                color: textMuted,
                background: 'none',
                border: 'none',
                padding: '4px',
                cursor: 'pointer',
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              ✕
            </button>
          </div>

          <LocationTimeline
            employeeId={item.employee_id}
            date={attendanceDateStr}
            readOnly={true}
          />

          <button
            onClick={() => setShowDayTimeline(false)}
            style={{
              width: '100%',
              padding: '13px',
              marginTop: 16,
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
                  CHECK-IN HISTORY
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
                  GPS PUNCH LOGS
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
              📍{' '}
              {viewMode === 'today' && `Today · ${getTodayStr()}`}
              {viewMode === 'month' && `${getMonthName(month)} ${year}`}
              {viewMode === 'custom' && filterDate && formatDate(filterDate)}
              {viewMode === 'all' && 'All Records'}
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
            { key: 'today', label: '📅 Today', onClick: loadTodayData },
            { key: 'month', label: '📊 Month', onClick: loadMonthData },
            { key: 'all', label: '📋 All', onClick: loadAllData },
          ].map((v) => {
            const active = viewMode === v.key;
            return (
              <button
                key={v.key}
                onClick={v.onClick}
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
        </div>
      </div>

      {/* FILTERS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <select
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value, 10))}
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
            onChange={(e) => setYear(parseInt(e.target.value, 10))}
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
            onClick={loadCustomDate}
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

        {/* Instant Search Bar */}
        <div style={{ position: 'relative' }}>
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
            placeholder="Filter by employee name, ID, or GPS address..."
            style={{
              width: '100%',
              padding: '10px 34px 10px 36px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '12px',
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
      </div>

      {/* CLICKABLE STATS MATRIX */}
      <div style={{ padding: '0 16px 10px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '8px',
          }}
        >
          {[
            { key: 'all', value: stats.total, label: 'Total', color: '#0EA5E9' },
            { key: 'in', value: stats.checkedIn, label: 'In', color: '#16A34A' },
            { key: 'out', value: stats.checkedOut, label: 'Out', color: '#8B5CF6' },
            { key: 'late', value: stats.late, label: 'Late', color: '#F59E0B' },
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
                  borderRadius: '14px',
                  padding: '11px 6px 9px',
                  textAlign: 'center',
                  border: `1.5px solid ${active ? stat.color : border}`,
                  boxShadow: cardShadow,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    width: '18px',
                    height: '3px',
                    borderRadius: '999px',
                    background: stat.color,
                    marginBottom: '6px',
                  }}
                />
                <div
                  style={{
                    fontSize: '19px',
                    fontWeight: 900,
                    color: textPrimary,
                    lineHeight: 1,
                    letterSpacing: '-0.5px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stat.value}
                </div>
                <div
                  style={{
                    fontSize: '8.5px',
                    fontWeight: 800,
                    color: stat.color,
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                    marginTop: '4px',
                  }}
                >
                  {stat.label}
                </div>
              </button>
            );
          })}
        </div>

        {/* Extra Quick Pills if Forgotten or Screenshots exist */}
        {(forgottenCount > 0 || screenshotCount > 0) && (
          <div
            style={{
              display: 'flex',
              gap: '6px',
              marginTop: '8px',
              flexWrap: 'wrap',
            }}
          >
            {forgottenCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) =>
                    prev === 'forgotten' ? 'all' : 'forgotten'
                  )
                }
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  border: `1px solid ${
                    statusFilter === 'forgotten' ? '#F97316' : border
                  }`,
                  background:
                    statusFilter === 'forgotten' ? '#F97316' : cardBg,
                  color:
                    statusFilter === 'forgotten' ? '#FFFFFF' : textSecondary,
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                ⚠️ Forgotten ({forgottenCount})
              </button>
            )}
            {screenshotCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) =>
                    prev === 'screenshot' ? 'all' : 'screenshot'
                  )
                }
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  border: `1px solid ${
                    statusFilter === 'screenshot' ? '#0EA5E9' : border
                  }`,
                  background:
                    statusFilter === 'screenshot' ? '#0EA5E9' : cardBg,
                  color:
                    statusFilter === 'screenshot' ? '#FFFFFF' : textSecondary,
                  fontSize: '10px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                📸 Screenshots ({screenshotCount})
              </button>
            )}
          </div>
        )}
      </div>

      {/* RESULTS COUNT */}
      <div
        style={{
          padding: '0 16px 8px',
          fontSize: '11px',
          color: textMuted,
          fontWeight: 600,
        }}
      >
        {displayedCheckins.length}{' '}
        {displayedCheckins.length === 1 ? 'record' : 'records'} found
      </div>

      {/* LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        {displayedCheckins.length === 0 ? (
          <div
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
            }}
          >
            <div style={{ fontSize: '44px', marginBottom: '12px' }}>📍</div>
            <p
              style={{
                fontSize: '14px',
                fontWeight: 700,
                color: textSecondary,
                margin: 0,
              }}
            >
              No check-in/out records
            </p>
          </div>
        ) : (
          displayedCheckins.map((item, idx) => {
            const statusColor =
              item.status === 'Checked In'
                ? '#16A34A'
                : item.status === 'Checked Out (Late)'
                ? THEME.amber
                : THEME.purple;

            const checkInDate = item.check_in_time
              ? new Date(item.check_in_time)
              : null;
            const checkOutDate = item.check_out_time
              ? new Date(item.check_out_time)
              : null;

            return (
              <div
                key={item.id ?? idx}
                onClick={() => setSelectedRecord(item)}
                style={{
                  marginBottom: '10px',
                  padding: '14px',
                  background: cardBg,
                  borderRadius: THEME.radiusLg,
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '10px',
                    paddingBottom: '10px',
                    borderBottom: `1px solid ${border}`,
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
                          fontSize: '12px',
                          fontWeight: 800,
                          color: textPrimary,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.employee?.name || 'Unknown'}
                      </div>
                      <div
                        style={{
                          fontSize: '10px',
                          color: textMuted,
                          fontWeight: 600,
                        }}
                      >
                        {item.employee?.employee_id} · {formatDate(checkInDate)}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: THEME.radiusPill,
                      fontSize: '9px',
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
                    gap: '8px',
                    marginBottom: '8px',
                  }}
                >
                  <div
                    style={{
                      background: surfaceBg,
                      borderRadius: '10px',
                      padding: '10px',
                      border: `1px solid ${border}`,
                    }}
                  >
                    <div
                      style={{
                        fontSize: '9px',
                        fontWeight: 800,
                        color: '#16A34A',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        marginBottom: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>✓</span> Check In
                    </div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 800,
                        color: textPrimary,
                      }}
                    >
                      {checkInDate ? formatTime(checkInDate) : '—'}
                    </div>
                    {item.check_in_address && (
                      <div
                        style={{
                          fontSize: '9px',
                          color: textMuted,
                          marginTop: '4px',
                          lineHeight: 1.3,
                          wordBreak: 'break-word',
                          fontWeight: 500,
                        }}
                      >
                        📍 {item.check_in_address.slice(0, 40)}
                        {item.check_in_address.length > 40 ? '…' : ''}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      background: surfaceBg,
                      borderRadius: '10px',
                      padding: '10px',
                      border: `1px solid ${border}`,
                    }}
                  >
                    <div
                      style={{
                        fontSize: '9px',
                        fontWeight: 800,
                        color: THEME.red,
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        marginBottom: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span>↑</span> Check Out
                    </div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 800,
                        color: textPrimary,
                      }}
                    >
                      {checkOutDate ? formatTime(checkOutDate) : '—'}
                    </div>
                    {item.check_out_address && (
                      <div
                        style={{
                          fontSize: '9px',
                          color: textMuted,
                          marginTop: '4px',
                          lineHeight: 1.3,
                          wordBreak: 'break-word',
                          fontWeight: 500,
                        }}
                      >
                        📍 {item.check_out_address.slice(0, 40)}
                        {item.check_out_address.length > 40 ? '…' : ''}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '8px',
                    borderTop: `1px solid ${border}`,
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      color: textSecondary,
                      fontWeight: 600,
                    }}
                  >
                    ⏱️ Working Hours
                  </div>
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 800,
                      color:
                        item.working_hours > 8
                          ? '#16A34A'
                          : item.working_hours > 4
                          ? THEME.amber
                          : THEME.red,
                    }}
                  >
                    {item.working_hours ? `${item.working_hours}h` : '—'}
                  </div>
                </div>

                {item.forgotten_checkout && (
                  <div
                    style={{
                      marginTop: '8px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: THEME.orangeSoft,
                      color: '#B45309',
                      fontSize: '9px',
                      fontWeight: 800,
                      display: 'inline-block',
                      border: `1px solid ${THEME.orange}30`,
                    }}
                  >
                    ⚠️ Forgotten check-out
                  </div>
                )}

                {item.timeline_screenshot_url && (
                  <div
                    style={{
                      marginTop: '8px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      background: 'rgba(22, 163, 74, 0.12)',
                      color: '#16A34A',
                      fontSize: '9px',
                      fontWeight: 800,
                      display: 'inline-block',
                      border: '1px solid rgba(22, 163, 74, 0.3)',
                      marginLeft: item.forgotten_checkout ? '6px' : 0,
                    }}
                  >
                    📸 Screenshot attached
                  </div>
                )}
                {item.timeline_screenshot_required &&
                  !item.timeline_screenshot_url && (
                    <div
                      style={{
                        marginTop: '8px',
                        padding: '5px 10px',
                        borderRadius: '8px',
                        background: THEME.redSoft,
                        color: THEME.red,
                        fontSize: '9px',
                        fontWeight: 800,
                        display: 'inline-block',
                        border: `1px solid ${THEME.red}30`,
                        marginLeft: item.forgotten_checkout ? '6px' : 0,
                      }}
                    >
                      📸 Missing screenshot
                    </div>
                  )}
              </div>
            );
          })
        )}
      </div>

      {/* MODALS */}
      {renderModal()}
      {renderScreenshotModal()}
      {renderDayTimelineModal()}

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
                onClick={() => !downloading && setShowDownloadModal(false)}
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

export default AdminCheckinHistory;