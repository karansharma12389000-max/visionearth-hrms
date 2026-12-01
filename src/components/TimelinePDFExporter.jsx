// src/components/TimelinePDFExporter.jsx
//
// Vision Earthcare HRMS — Official Monthly & Custom-Date Timeline PDF Exporter
//
// ✅ Full Month export OR Custom Dates multi-select calendar (with activity dots)
// ✅ Automatically rotates vertical /vision-earth-logo.png to proper horizontal orientation
// ✅ Official circular royal-blue company stamp ("Vision Earthcare Technologies Pvt Ltd") — no signature
// ✅ Clean executive A4 document layout with Summary table + full auto-paginated daily logs
//
// REQUIRES: jspdf

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { jsPDF } from 'jspdf';
import { supabase } from '../services/supabase';
import { getMonthName, formatDate } from '../utils/helpers';
import { useTheme } from '../context/ThemeContext';
import { THEME, isDark } from '../utils/designTokens';

// ============================================
// CORPORATE PALETTE (Print-Ready Executive Theme)
// ============================================
const BRAND = {
  primary: [5, 150, 105],       // #059669 Emerald
  primaryDark: [6, 78, 59],     // #064E3B Deep Forest
  primarySoft: [236, 253, 245], // #ECFDF5 Mint Tint
  primaryBorder: [167, 243, 208],
  ink: [15, 23, 42],            // #0F172A Slate 900
  inkSecondary: [51, 65, 85],   // #334155 Slate 700
  inkMuted: [100, 116, 139],    // #64748B Slate 500
  surface: [248, 250, 252],     // #F8FAFC Slate 50
  surfaceAlt: [241, 245, 249],  // #F1F5F9 Slate 100
  border: [226, 232, 240],      // #E2E8F0 Slate 200
  white: [255, 255, 255],
  red: [220, 38, 38],
  redSoft: [254, 242, 242],
  amber: [217, 119, 6],
  amberSoft: [255, 251, 235],
  blue: [37, 99, 235],
  blueSoft: [239, 246, 255],
  purple: [124, 58, 237],
  purpleSoft: [245, 243, 255],
};

// ============================================
// HELPERS
// ============================================
const pad2 = (n) => String(n).padStart(2, '0');

const dateStrFrom = (year, month, day) =>
  `${year}-${pad2(month)}-${pad2(day)}`;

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

const resolveLocationLabel = (address, gps) => {
  const trimmed = (address || '').trim();
  if (trimmed) return trimmed;
  if (typeof gps === 'string' && gps.trim()) {
    const parts = gps.split(',').map((s) => parseFloat(s.trim()));
    if (
      parts.length === 2 &&
      Number.isFinite(parts[0]) &&
      Number.isFinite(parts[1])
    ) {
      return `${parts[0].toFixed(5)}, ${parts[1].toFixed(5)}`;
    }
  }
  return null;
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

const fmtDateShort = (dateStr) => {
  try {
    const d = new Date(`${dateStr}T12:00:00+05:30`);
    return d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      weekday: 'short',
    });
  } catch {
    return dateStr;
  }
};

const statusInfo = (s) => {
  const map = {
    P: { label: 'Present', color: BRAND.primary, bg: BRAND.primarySoft },
    Present: { label: 'Present', color: BRAND.primary, bg: BRAND.primarySoft },
    A: { label: 'Absent', color: BRAND.red, bg: BRAND.redSoft },
    Absent: { label: 'Absent', color: BRAND.red, bg: BRAND.redSoft },
    D: { label: 'Delayed', color: BRAND.amber, bg: BRAND.amberSoft },
    Delayed: { label: 'Delayed', color: BRAND.amber, bg: BRAND.amberSoft },
    B: { label: 'Beyond Delay', color: BRAND.red, bg: BRAND.redSoft },
    'Beyond Delay': { label: 'Beyond Delay', color: BRAND.red, bg: BRAND.redSoft },
    L: { label: 'Leave', color: BRAND.blue, bg: BRAND.blueSoft },
    Leave: { label: 'Leave', color: BRAND.blue, bg: BRAND.blueSoft },
    F: { label: 'Forgot Out', color: BRAND.amber, bg: BRAND.amberSoft },
    Forgotten: { label: 'Forgot Out', color: BRAND.amber, bg: BRAND.amberSoft },
  };
  return map[s] || { label: s || 'Recorded', color: BRAND.inkMuted, bg: BRAND.surfaceAlt };
};

// ============================================
// LOAD & NORMALIZE HORIZONTAL LOGO
// Automatically rotates vertical VEC logo (-90 deg) so text is horizontal
// ============================================
const loadCompanyLogoHorizontal = () => {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = img.naturalWidth || 200;
          const h = img.naturalHeight || 200;
          const isVertical = h > w * 1.05;

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');

          if (isVertical) {
            canvas.width = h;
            canvas.height = w;
            ctx.translate(h / 2, w / 2);
            ctx.rotate(-Math.PI / 2);
            ctx.drawImage(img, -w / 2, -h / 2, w, h);
          } else {
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(img, 0, 0, w, h);
          }

          resolve({
            dataUrl: canvas.toDataURL('image/png'),
            aspect: canvas.width / canvas.height,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = '/vision-earth-logo.png';
    } catch {
      resolve(null);
    }
  });
};

// ============================================
// GENERATE OFFICIAL CIRCULAR COMPANY STAMP (NO SIGNATURE)
// ============================================
const createCompanyStampDataUrl = () => {
  try {
    const size = 440;
    const cx = size / 2;
    const cy = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const ink = '#1E40AF';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;

    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 198, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 187, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.stroke();

    const ringText = 'VISION EARTHCARE TECHNOLOGIES PVT LTD  •  ';
    const textRadius = 156;
    ctx.font = 'bold 25px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const totalChars = ringText.length;
    const startAngle = -Math.PI * 0.85;
    const stepAngle = (Math.PI * 2) / totalChars;

    for (let i = 0; i < totalChars; i++) {
      const angle = startAngle + i * stepAngle;
      ctx.save();
      ctx.translate(
        cx + Math.cos(angle) * textRadius,
        cy + Math.sin(angle) * textRadius
      );
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillText(ringText[i], 0, 0);
      ctx.restore();
    }

    ctx.font = 'bold 24px Helvetica, Arial, sans-serif';
    ctx.fillText('VERIFIED', cx, cy - 16);

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 72, cy + 4);
    ctx.lineTo(cx + 72, cy + 4);
    ctx.stroke();

    ctx.font = 'bold 18px Helvetica, Arial, sans-serif';
    ctx.fillText('HRMS RECORD', cx, cy + 26);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
};

// ============================================
// FETCH MONTH ACTIVITY DATES (FOR CALENDAR DOTS)
// ============================================
const fetchMonthActivityDates = async (employeeId, year, month) => {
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
    console.warn('fetchMonthActivityDates failed:', err);
  }
  return set;
};

// ============================================
// FETCH EVENTS FOR A SINGLE DAY
// ============================================
const fetchDayEvents = async (employeeId, dateStr) => {
  if (!employeeId || !dateStr) return { events: [], summary: null };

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
        'id, check_in_time, check_out_time, check_in_address, check_out_address, check_in_gps, check_out_gps, working_hours, status'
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

  if (checkInTime && (checkInGps || checkInAddress)) {
    const dt = checkInTime instanceof Date ? checkInTime : new Date(checkInTime);
    if (!isNaN(dt.getTime())) {
      events.push({
        type: 'checkin',
        time: dt.toISOString(),
        location_name: resolveLocationLabel(checkInAddress, checkInGps),
      });
    }
  }

  pingsData.forEach((p) => {
    events.push({
      type: 'ping',
      time: p.ping_time,
      location_name:
        p.location_name || resolveLocationLabel(null, `${p.lat},${p.lng}`),
    });
  });

  if (checkOutTime && (checkOutGps || checkOutAddress)) {
    const dt =
      checkOutTime instanceof Date ? checkOutTime : new Date(checkOutTime);
    if (!isNaN(dt.getTime())) {
      events.push({
        type: 'checkout',
        time: dt.toISOString(),
        location_name: resolveLocationLabel(checkOutAddress, checkOutGps),
      });
    }
  }

  events.sort((a, b) => new Date(a.time) - new Date(b.time));

  const totalPings = events.filter((e) => e.type === 'ping').length;
  const checkInEvent = events.find((e) => e.type === 'checkin');
  const checkOutEvent = events.find((e) => e.type === 'checkout');
  const hoursVal = att?.working_hours ?? cio?.working_hours ?? null;

  const summary = {
    status: att?.status || null,
    totalEvents: events.length,
    totalPings,
    checkInTime: checkInEvent ? fmtTimeOnly(new Date(checkInEvent.time)) : '—',
    checkOutTime: checkOutEvent ? fmtTimeOnly(new Date(checkOutEvent.time)) : '—',
    workingHours: hoursVal,
  };

  return { events, summary };
};

// ============================================
// MAIN COMPONENT
// ============================================
export const TimelinePDFExporter = ({ employeeId, employeeName }) => {
  const { theme } = useTheme();
  const dark = isDark(theme);

  const now = new Date();
  const todayIST = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const [showModal, setShowModal] = useState(false);
  const [exportMode, setExportMode] = useState('month'); // 'month' | 'custom'
  const [exportMonth, setExportMonth] = useState(now.getMonth() + 1);
  const [exportYear, setExportYear] = useState(now.getFullYear());

  // Custom date calendar state
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1);
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [activityDates, setActivityDates] = useState(new Set());
  const [selectedCustomDates, setSelectedCustomDates] = useState([]);
  const [loadingCal, setLoadingCal] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState('');

  // Load activity dots when custom calendar is visible
  useEffect(() => {
    if (!showModal || exportMode !== 'custom' || !employeeId) return;
    let cancelled = false;
    (async () => {
      setLoadingCal(true);
      const set = await fetchMonthActivityDates(employeeId, calYear, calMonth);
      if (!cancelled) {
        setActivityDates(set);
        setLoadingCal(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showModal, exportMode, employeeId, calYear, calMonth]);

  const toggleCustomDate = (ds) => {
    if (!ds || ds > todayIST) return;
    setSelectedCustomDates((prev) =>
      prev.includes(ds) ? prev.filter((d) => d !== ds) : [...prev, ds].sort()
    );
  };

  const selectAllActiveInMonth = () => {
    const active = Array.from(activityDates)
      .filter((d) => d <= todayIST)
      .sort();
    if (active.length === 0) {
      toast('No active dates in this month', { icon: '📅' });
      return;
    }
    setSelectedCustomDates((prev) =>
      Array.from(new Set([...prev, ...active])).sort()
    );
  };

  // ============================================
  // GENERATE OFFICIAL PDF
  // ============================================
  const generatePDF = async () => {
    if (!employeeId) {
      toast.error('Please select an employee first');
      return;
    }

    if (exportMode === 'custom' && selectedCustomDates.length === 0) {
      toast.error('Please select at least one date on the calendar');
      return;
    }

    try {
      setGenerating(true);
      setProgress('Loading employee profile & company seal...');

      let targetDays = [];
      let periodLabel = '';
      let fileSuffix = '';

      if (exportMode === 'custom') {
        targetDays = [...selectedCustomDates].filter((d) => d <= todayIST).sort();
        if (targetDays.length === 1) {
          periodLabel = fmtDateLong(targetDays[0]);
          fileSuffix = targetDays[0];
        } else {
          periodLabel = `${formatDate(targetDays[0])} to ${formatDate(
            targetDays[targetDays.length - 1]
          )} (${targetDays.length} Selected Days)`;
          fileSuffix = `${targetDays[0]}_to_${targetDays[targetDays.length - 1]}`;
        }
      } else {
        const mm = pad2(exportMonth);
        const lastDay = new Date(exportYear, exportMonth, 0).getDate();
        targetDays = Array.from({ length: lastDay }, (_, i) => {
          const day = i + 1;
          return `${exportYear}-${mm}-${pad2(day)}`;
        }).filter((d) => d <= todayIST);
        periodLabel = `${getMonthName(exportMonth)} ${exportYear}`;
        fileSuffix = `${getMonthName(exportMonth)}_${exportYear}`;
      }

      if (targetDays.length === 0) {
        toast.error('No valid past/current dates to export');
        setGenerating(false);
        return;
      }

      const [empRes, logoObj] = await Promise.all([
        supabase
          .from('employees')
          .select('name, employee_id, department, designation, company, email, phone')
          .eq('id', employeeId)
          .maybeSingle(),
        loadCompanyLogoHorizontal(),
      ]);

      const stampDataUrl = createCompanyStampDataUrl();

      const empProfile = empRes.data || {};
      const displayEmpName = (empProfile.name || employeeName || 'Employee').trim();
      const displayEmpCode = empProfile.employee_id || '—';
      const displayDept = empProfile.department || '—';
      const displayDesignation = empProfile.designation || '';
      const displayCompany = empProfile.company || 'VISION EARTHCARE TECHNOLOGIES PVT LTD';

      setProgress(`Fetching ${targetDays.length} day(s) of timeline logs…`);
      const dayData = await Promise.all(
        targetDays.map(async (d) => {
          try {
            const res = await fetchDayEvents(employeeId, d);
            return { date: d, ...res };
          } catch (err) {
            console.warn('Fetch error for', d, err);
            return { date: d, events: [], summary: null };
          }
        })
      );

      setProgress('Formatting official report...');

      const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();   // 210mm
      const pageH = pdf.internal.pageSize.getHeight();  // 297mm
      const margin = 14;
      const contentW = pageW - margin * 2;              // 182mm

      // In Custom mode, include ALL user-selected days even if 0 events; in Month mode, include active days
      const pagesToRender =
        exportMode === 'custom'
          ? dayData
          : dayData.filter((d) => d.events.length > 0).length > 0
          ? dayData.filter((d) => d.events.length > 0)
          : dayData;

      const totalActiveDays = pagesToRender.filter((d) => d.events.length > 0).length;
      const totalEvents = pagesToRender.reduce((s, d) => s + d.events.length, 0);
      const totalPings = pagesToRender.reduce(
        (s, d) => s + (d.summary?.totalPings || 0),
        0
      );
      const totalHours = pagesToRender.reduce((s, d) => {
        const h = parseFloat(d.summary?.workingHours);
        return s + (Number.isFinite(h) ? h : 0);
      }, 0);

      const generatedOnStr = new Date().toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      // --------------------------------------------
      // SHARED HORIZONTAL LETTERHEAD & FOOTER DRAWERS
      // --------------------------------------------
      const drawLetterhead = (subtitleRight) => {
        pdf.setFillColor(...BRAND.primary);
        pdf.rect(0, 0, pageW, 3.5, 'F');

        pdf.setFillColor(...BRAND.surface);
        pdf.rect(0, 3.5, pageW, 28, 'F');

        pdf.setDrawColor(...BRAND.border);
        pdf.setLineWidth(0.35);
        pdf.line(0, 31.5, pageW, 31.5);

        const logoBoxX = margin;
        const logoBoxY = 7.5;
        const logoBoxW = 28;
        const logoBoxH = 19;
        pdf.setFillColor(...BRAND.white);
        pdf.roundedRect(logoBoxX, logoBoxY, logoBoxW, logoBoxH, 2.5, 2.5, 'F');
        pdf.setDrawColor(...BRAND.primaryBorder);
        pdf.setLineWidth(0.35);
        pdf.roundedRect(logoBoxX, logoBoxY, logoBoxW, logoBoxH, 2.5, 2.5, 'S');

        if (logoObj?.dataUrl) {
          const innerPad = 2;
          const maxW = logoBoxW - innerPad * 2;
          const maxH = logoBoxH - innerPad * 2;
          let drawW = maxW;
          let drawH = drawW / (logoObj.aspect || 1.4);
          if (drawH > maxH) {
            drawH = maxH;
            drawW = drawH * (logoObj.aspect || 1.4);
          }
          const drawX = logoBoxX + (logoBoxW - drawW) / 2;
          const drawY = logoBoxY + (logoBoxH - drawH) / 2;
          pdf.addImage(logoObj.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
        } else {
          pdf.setTextColor(...BRAND.primary);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(10);
          pdf.text('VEC', logoBoxX + logoBoxW / 2, logoBoxY + 11.5, {
            align: 'center',
          });
        }

        const textX = logoBoxX + logoBoxW + 5;
        pdf.setTextColor(...BRAND.ink);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(13.5);
        pdf.text('VISION EARTHCARE', textX, 14.5);

        pdf.setTextColor(...BRAND.primary);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.text('HUMAN RESOURCE MANAGEMENT SYSTEM', textX, 19.5);

        pdf.setTextColor(...BRAND.inkMuted);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.text('People  ·  Projects  ·  A Greener Tomorrow', textX, 24.2);

        pdf.setTextColor(...BRAND.primaryDark);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.text('OFFICIAL TIMELINE REPORT', pageW - margin, 14.5, {
          align: 'right',
        });

        pdf.setTextColor(...BRAND.inkSecondary);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.text(subtitleRight || periodLabel, pageW - margin, 20, {
          align: 'right',
        });

        pdf.setTextColor(...BRAND.inkMuted);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.text(`Generated: ${generatedOnStr}`, pageW - margin, 24.5, {
          align: 'right',
        });
      };

      // Official Stamp Authorization Block (Stamp ONLY — no signature)
      const drawOfficialStampBlock = (topY) => {
        const blockH = 34;
        pdf.setFillColor(...BRAND.surface);
        pdf.roundedRect(margin, topY, contentW, blockH, 2.5, 2.5, 'F');
        pdf.setDrawColor(...BRAND.border);
        pdf.setLineWidth(0.3);
        pdf.roundedRect(margin, topY, contentW, blockH, 2.5, 2.5, 'S');

        pdf.setTextColor(...BRAND.ink);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.text('OFFICIAL HRMS VERIFICATION & COMPANY SEAL', margin + 5, topY + 8);

        pdf.setTextColor(...BRAND.inkSecondary);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.text(
          'This document is an official system-generated attendance and GPS location timeline record',
          margin + 5,
          topY + 14.5
        );
        pdf.text(
          'authenticated under Vision Earthcare Technologies Pvt Ltd HRMS records.',
          margin + 5,
          topY + 19.5
        );

        pdf.setTextColor(...BRAND.inkMuted);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        pdf.text(
          `Vision Earthcare Technologies Pvt Ltd   |   Issued: ${generatedOnStr}`,
          margin + 5,
          topY + 27.5
        );

        if (stampDataUrl) {
          const stampSize = 28;
          const stampX = pageW - margin - stampSize - 6;
          const stampY = topY + (blockH - stampSize) / 2;
          pdf.addImage(stampDataUrl, 'PNG', stampX, stampY, stampSize, stampSize);
        }
      };

      const drawFooter = (pageNum, totalPages) => {
        const lineY = pageH - 12;
        pdf.setDrawColor(...BRAND.border);
        pdf.setLineWidth(0.3);
        pdf.line(margin, lineY, pageW - margin, lineY);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.setTextColor(...BRAND.inkMuted);
        pdf.text(
          'Vision Earthcare Technologies Pvt Ltd  ·  Official HRMS Timeline Record',
          margin,
          pageH - 7.5
        );
        pdf.setFont('helvetica', 'bold');
        pdf.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, pageH - 7.5, {
          align: 'right',
        });
      };

      // ═══════════════════════════════════════
      // PAGE 1: OFFICIAL COVER & SUMMARY
      // ═══════════════════════════════════════
      drawLetterhead(periodLabel);

      let y = 38;

      pdf.setFillColor(...BRAND.primaryDark);
      pdf.roundedRect(margin, y, contentW, 18, 3, 3, 'F');
      pdf.setFillColor(...BRAND.primary);
      pdf.roundedRect(margin, y, 3.5, 18, 2, 2, 'F');

      pdf.setTextColor(...BRAND.white);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.text(
        exportMode === 'custom'
          ? 'Employee Custom-Date Attendance & Location Timeline'
          : 'Employee Monthly Attendance & Location Timeline',
        margin + 8,
        y + 8
      );

      pdf.setTextColor(...BRAND.primaryBorder);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.text(
        `Official Field & Office Activity Log  |  Period: ${periodLabel}`,
        margin + 8,
        y + 13.8
      );

      y += 23;

      // Employee Details Card
      const infoH = 32;
      pdf.setFillColor(...BRAND.white);
      pdf.roundedRect(margin, y, contentW, infoH, 3, 3, 'F');
      pdf.setDrawColor(...BRAND.border);
      pdf.setLineWidth(0.35);
      pdf.roundedRect(margin, y, contentW, infoH, 3, 3, 'S');

      pdf.setFillColor(...BRAND.surfaceAlt);
      pdf.rect(margin + 0.2, y + 0.2, contentW - 0.4, 7, 'F');
      pdf.setTextColor(...BRAND.inkSecondary);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      pdf.text('EMPLOYEE INFORMATION', margin + 4, y + 4.8);

      const midX = margin + contentW / 2 + 2;

      pdf.setFontSize(7.5);
      pdf.setTextColor(...BRAND.inkMuted);
      pdf.setFont('helvetica', 'bold');
      pdf.text('EMPLOYEE NAME:', margin + 4, y + 13.5);
      pdf.setTextColor(...BRAND.ink);
      pdf.setFontSize(9);
      pdf.text(displayEmpName, margin + 35, y + 13.5);

      pdf.setFontSize(7.5);
      pdf.setTextColor(...BRAND.inkMuted);
      pdf.text('EMPLOYEE ID:', midX, y + 13.5);
      pdf.setTextColor(...BRAND.ink);
      pdf.setFontSize(8.5);
      pdf.text(displayEmpCode, midX + 26, y + 13.5);

      pdf.setFontSize(7.5);
      pdf.setTextColor(...BRAND.inkMuted);
      pdf.text('DEPARTMENT:', margin + 4, y + 20.5);
      pdf.setTextColor(...BRAND.inkSecondary);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text(
        displayDesignation ? `${displayDept} (${displayDesignation})` : displayDept,
        margin + 35,
        y + 20.5
      );

      pdf.setFontSize(7.5);
      pdf.setTextColor(...BRAND.inkMuted);
      pdf.setFont('helvetica', 'bold');
      pdf.text('COMPANY:', midX, y + 20.5);
      pdf.setTextColor(...BRAND.inkSecondary);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text(displayCompany, midX + 26, y + 20.5);

      pdf.setFontSize(7.5);
      pdf.setTextColor(...BRAND.inkMuted);
      pdf.setFont('helvetica', 'bold');
      pdf.text('REPORT PERIOD:', margin + 4, y + 27.5);
      pdf.setTextColor(...BRAND.primary);
      pdf.setFontSize(8.2);
      pdf.text(periodLabel, margin + 35, y + 27.5);

      pdf.setFontSize(7.5);
      pdf.setTextColor(...BRAND.inkMuted);
      pdf.text('ISSUE DATE:', midX, y + 27.5);
      pdf.setTextColor(...BRAND.inkSecondary);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.text(generatedOnStr, midX + 26, y + 27.5);

      y += infoH + 6;

      // 4 KPI Summary Cards
      const kpis = [
        {
          label: exportMode === 'custom' ? 'SELECTED DAYS' : 'ACTIVE DAYS',
          value: String(
            exportMode === 'custom' ? pagesToRender.length : totalActiveDays
          ),
          sub: exportMode === 'custom' ? `${totalActiveDays} with activity` : 'Days logged',
          accent: BRAND.primary,
          bg: BRAND.primarySoft,
        },
        {
          label: 'TOTAL HOURS',
          value: `${totalHours.toFixed(1)}h`,
          sub: 'Recorded duration',
          accent: BRAND.blue,
          bg: BRAND.blueSoft,
        },
        {
          label: 'TIMELINE EVENTS',
          value: String(totalEvents),
          sub: 'Check-in/out & pings',
          accent: BRAND.purple,
          bg: BRAND.purpleSoft,
        },
        {
          label: 'LOCATION PINGS',
          value: String(totalPings),
          sub: 'Route checkpoints',
          accent: BRAND.amber,
          bg: BRAND.amberSoft,
        },
      ];

      const kpiGap = 3.5;
      const kpiW = (contentW - kpiGap * 3) / 4;
      const kpiH = 22;

      kpis.forEach((k, idx) => {
        const kx = margin + idx * (kpiW + kpiGap);
        pdf.setFillColor(...k.bg);
        pdf.roundedRect(kx, y, kpiW, kpiH, 2.5, 2.5, 'F');
        pdf.setDrawColor(...BRAND.border);
        pdf.setLineWidth(0.25);
        pdf.roundedRect(kx, y, kpiW, kpiH, 2.5, 2.5, 'S');

        pdf.setFillColor(...k.accent);
        pdf.rect(kx, y, kpiW, 1.8, 'F');

        pdf.setTextColor(...BRAND.inkMuted);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(6.5);
        pdf.text(k.label, kx + 3.5, y + 6.5);

        pdf.setTextColor(...k.accent);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(13.5);
        pdf.text(k.value, kx + 3.5, y + 13.8);

        pdf.setTextColor(...BRAND.inkMuted);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.5);
        pdf.text(k.sub, kx + 3.5, y + 18.8);
      });

      y += kpiH + 7;

      // Summary Overview Table
      pdf.setTextColor(...BRAND.ink);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text(
        exportMode === 'custom'
          ? 'Selected Dates Attendance & Route Summary'
          : 'Monthly Attendance & Route Summary',
        margin,
        y
      );
      y += 3.5;

      const sumCols = [
        { label: 'DATE', w: 42 },
        { label: 'STATUS', w: 32 },
        { label: 'CHECK-IN', w: 28 },
        { label: 'CHECK-OUT', w: 28 },
        { label: 'PINGS', w: 22 },
        { label: 'HOURS', w: contentW - (42 + 32 + 28 + 28 + 22) },
      ];

      const drawSummaryHeader = (topY) => {
        pdf.setFillColor(...BRAND.primaryDark);
        pdf.rect(margin, topY, contentW, 7.2, 'F');
        pdf.setTextColor(...BRAND.white);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.2);
        let cx = margin;
        sumCols.forEach((col) => {
          pdf.text(col.label, cx + 3, topY + 4.9);
          cx += col.w;
        });
        return topY + 7.2;
      };

      y = drawSummaryHeader(y);

      pagesToRender.forEach((d, idx) => {
        const rowH = 6.2;
        if (y + rowH > pageH - 54) {
          pdf.addPage();
          drawLetterhead(periodLabel);
          y = 38;
          y = drawSummaryHeader(y);
        }

        if (idx % 2 === 1) {
          pdf.setFillColor(...BRAND.surface);
          pdf.rect(margin, y, contentW, rowH, 'F');
        }

        pdf.setDrawColor(...BRAND.border);
        pdf.setLineWidth(0.15);
        pdf.line(margin, y + rowH, margin + contentW, y + rowH);

        const st = statusInfo(d.summary?.status);
        let cx = margin;

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.4);
        pdf.setTextColor(...BRAND.ink);
        pdf.text(fmtDateShort(d.date), cx + 3, y + 4.3);
        cx += sumCols[0].w;

        pdf.setTextColor(...st.color);
        pdf.text(st.label, cx + 3, y + 4.3);
        cx += sumCols[1].w;

        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(...BRAND.inkSecondary);
        pdf.text(d.summary?.checkInTime || '—', cx + 3, y + 4.3);
        cx += sumCols[2].w;

        pdf.text(d.summary?.checkOutTime || '—', cx + 3, y + 4.3);
        cx += sumCols[3].w;

        pdf.text(String(d.summary?.totalPings ?? 0), cx + 3, y + 4.3);
        cx += sumCols[4].w;

        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(...BRAND.ink);
        pdf.text(
          d.summary?.workingHours != null ? `${d.summary.workingHours}h` : '—',
          cx + 3,
          y + 4.3
        );

        y += rowH;
      });

      const stampBlockY = Math.min(Math.max(y + 6, pageH - 50), pageH - 48);
      if (y + 42 > pageH - 14) {
        pdf.addPage();
        drawLetterhead(periodLabel);
        drawOfficialStampBlock(38);
      } else {
        drawOfficialStampBlock(stampBlockY);
      }

      // ═══════════════════════════════════════
      // DAILY TIMELINE LOG PAGES
      // ═══════════════════════════════════════
      for (let i = 0; i < pagesToRender.length; i++) {
        const { date, events, summary } = pagesToRender[i];
        setProgress(`Rendering day ${i + 1} of ${pagesToRender.length}...`);

        pdf.addPage();
        drawLetterhead(`${displayEmpName}  ·  ${fmtDateLong(date)}`);

        let cursorY = 37;

        pdf.setFillColor(...BRAND.primarySoft);
        pdf.roundedRect(margin, cursorY, contentW, 13, 2.5, 2.5, 'F');
        pdf.setDrawColor(...BRAND.primaryBorder);
        pdf.setLineWidth(0.3);
        pdf.roundedRect(margin, cursorY, contentW, 13, 2.5, 2.5, 'S');

        pdf.setTextColor(...BRAND.primaryDark);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.text(fmtDateLong(date), margin + 4, cursorY + 5.5);

        pdf.setTextColor(...BRAND.inkSecondary);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.text(
          `Employee: ${displayEmpName} (${displayEmpCode})   ·   Total Logged Events: ${events.length}`,
          margin + 4,
          cursorY + 10.5
        );

        cursorY += 16.5;

        const stChip = statusInfo(summary?.status);
        const dayCards = [
          { label: 'STATUS', value: stChip.label, color: stChip.color },
          { label: 'CHECK-IN', value: summary?.checkInTime || '—', color: BRAND.primary },
          { label: 'CHECK-OUT', value: summary?.checkOutTime || '—', color: BRAND.red },
          { label: 'PINGS', value: String(summary?.totalPings || 0), color: BRAND.purple },
          {
            label: 'WORKING HOURS',
            value: summary?.workingHours != null ? `${summary.workingHours}h` : '—',
            color: BRAND.blue,
          },
        ];

        const dGap = 2.5;
        const dW = (contentW - dGap * (dayCards.length - 1)) / dayCards.length;
        const dH = 15.5;

        dayCards.forEach((dc, idx) => {
          const dx = margin + idx * (dW + dGap);
          pdf.setFillColor(...BRAND.white);
          pdf.roundedRect(dx, cursorY, dW, dH, 2, 2, 'F');
          pdf.setDrawColor(...BRAND.border);
          pdf.setLineWidth(0.25);
          pdf.roundedRect(dx, cursorY, dW, dH, 2, 2, 'S');

          pdf.setFillColor(...dc.color);
          pdf.rect(dx, cursorY, 1.8, dH, 'F');

          pdf.setTextColor(...BRAND.inkMuted);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(6);
          pdf.text(dc.label, dx + 4, cursorY + 5.2);

          pdf.setTextColor(...dc.color);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(9.5);
          pdf.text(dc.value, dx + 4, cursorY + 12);
        });

        cursorY += dH + 6;

        const colNum = 10;
        const colTime = 22;
        const colType = 25;
        const colEventId = 29;
        const colLoc = contentW - colNum - colTime - colType - colEventId;

        const colStarts = [
          margin,
          margin + colNum,
          margin + colNum + colTime,
          margin + colNum + colTime + colType,
          margin + colNum + colTime + colType + colLoc,
        ];

        const drawLogTableHeader = (topY) => {
          pdf.setFillColor(...BRAND.primaryDark);
          pdf.rect(margin, topY, contentW, 8, 'F');
          pdf.setTextColor(...BRAND.white);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(7.5);
          pdf.text('#', colStarts[0] + 3, topY + 5.3);
          pdf.text('TIME (IST)', colStarts[1] + 2.5, topY + 5.3);
          pdf.text('ACTIVITY', colStarts[2] + 2.5, topY + 5.3);
          pdf.text('CAPTURED LOCATION ADDRESS', colStarts[3] + 2.5, topY + 5.3);
          pdf.text('EVENT REF', colStarts[4] + 2.5, topY + 5.3);
          return topY + 8;
        };

        cursorY = drawLogTableHeader(cursorY);

        if (events.length === 0) {
          const emptyH = 14;
          pdf.setFillColor(...BRAND.surface);
          pdf.rect(margin, cursorY, contentW, emptyH, 'F');
          pdf.setDrawColor(...BRAND.border);
          pdf.rect(margin, cursorY, contentW, emptyH, 'S');
          pdf.setTextColor(...BRAND.inkMuted);
          pdf.setFont('helvetica', 'italic');
          pdf.setFontSize(8.5);
          pdf.text(
            'No GPS check-in/out or ping events recorded on this date.',
            margin + contentW / 2,
            cursorY + 8.8,
            { align: 'center' }
          );
          cursorY += emptyH;
        }

        for (let j = 0; j < events.length; j++) {
          const e = events[j];
          const idx = j + 1;
          const time = fmtTimeOnly(new Date(e.time));
          const isCheckIn = e.type === 'checkin';
          const isCheckOut = e.type === 'checkout';

          const typeLabel = isCheckIn
            ? 'Check-In'
            : isCheckOut
            ? 'Check-Out'
            : 'Location Ping';

          const badgeColor = isCheckIn
            ? BRAND.primary
            : isCheckOut
            ? BRAND.red
            : BRAND.purple;

          const badgeBg = isCheckIn
            ? BRAND.primarySoft
            : isCheckOut
            ? BRAND.redSoft
            : BRAND.purpleSoft;

          const fullAddress = e.location_name || 'Address not recorded';
          const eventId = `${String(date).replace(/-/g, '')}-${pad2(idx)}`;

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.8);
          const wrappedLines = pdf.splitTextToSize(fullAddress, colLoc - 5);
          const lineHeight = 3.8;
          const rowH = Math.max(10, wrappedLines.length * lineHeight + 5);

          if (cursorY + rowH > pageH - 18) {
            pdf.addPage();
            drawLetterhead(`${displayEmpName}  ·  ${fmtDateLong(date)} (Cont.)`);
            cursorY = 37;
            cursorY = drawLogTableHeader(cursorY);
          }

          if (j % 2 === 1) {
            pdf.setFillColor(...BRAND.surface);
            pdf.rect(margin, cursorY, contentW, rowH, 'F');
          }

          pdf.setDrawColor(...BRAND.border);
          pdf.setLineWidth(0.2);
          pdf.line(margin, cursorY + rowH, margin + contentW, cursorY + rowH);
          pdf.line(margin, cursorY, margin, cursorY + rowH);
          pdf.line(margin + contentW, cursorY, margin + contentW, cursorY + rowH);

          for (let c = 1; c < colStarts.length; c++) {
            pdf.line(colStarts[c], cursorY, colStarts[c], cursorY + rowH);
          }

          const baselineY = cursorY + 5.6;

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8);
          pdf.setTextColor(...BRAND.inkSecondary);
          pdf.text(String(idx), colStarts[0] + 3, baselineY);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8);
          pdf.setTextColor(...BRAND.ink);
          pdf.text(time, colStarts[1] + 2.5, baselineY);

          pdf.setFillColor(...badgeBg);
          pdf.roundedRect(colStarts[2] + 2, cursorY + 2.2, colType - 4, 5.2, 1.5, 1.5, 'F');
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(6.8);
          pdf.setTextColor(...badgeColor);
          pdf.text(typeLabel, colStarts[2] + colType / 2, cursorY + 5.6, {
            align: 'center',
          });

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.8);
          pdf.setTextColor(...BRAND.ink);
          wrappedLines.forEach((line, li) => {
            pdf.text(line, colStarts[3] + 2.5, baselineY + li * lineHeight);
          });

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.2);
          pdf.setTextColor(...BRAND.inkMuted);
          pdf.text(eventId, colStarts[4] + 2.5, baselineY);

          cursorY += rowH;
        }
      }

      const finalPageCount = pdf.internal.getNumberOfPages();
      for (let p = 1; p <= finalPageCount; p++) {
        pdf.setPage(p);
        drawFooter(p, finalPageCount);
      }

      const safeName = displayEmpName
        .replace(/[^a-zA-Z0-9]/g, '_')
        .replace(/_+/g, '_')
        .slice(0, 32);
      const fileName = `Vision_Earthcare_Timeline_${safeName}_${fileSuffix}.pdf`;

      pdf.save(fileName);

      toast.success(`Downloaded ${fileName}`);
      setShowModal(false);
    } catch (err) {
      console.error('PDF generation failed:', err);
      toast.error('Failed to generate PDF. Please try again.');
    } finally {
      setGenerating(false);
      setProgress('');
    }
  };

  const cardBg = dark ? THEME.dark.card : THEME.cardBg;
  const textPrimary = dark ? THEME.dark.text : THEME.text;
  const textMuted = dark ? THEME.dark.textMuted : THEME.textMuted;
  const textSecondary = dark ? THEME.dark.textSecondary : THEME.textSecondary;
  const border = dark ? THEME.dark.border : THEME.border;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        title="Download Timeline PDF"
        aria-label="Download Timeline PDF"
        style={{
          width: '40px',
          height: '40px',
          borderRadius: '50%',
          border: 'none',
          background: dark
            ? 'rgba(59,130,246,0.15)'
            : 'linear-gradient(135deg, #DBEAFE, #BFDBFE)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 12px rgba(59,130,246,0.25)',
          padding: 0,
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke={THEME.blue}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3v12" />
          <path d="M7 10l5 5 5-5" />
          <path d="M4 20h16" />
        </svg>
      </button>

      {showModal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => {
              if (generating) return;
              setShowModal(false);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
              background: 'rgba(0,0,0,0.6)',
              backdropFilter: 'blur(6px)',
              zIndex: 99999,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: cardBg,
                borderRadius: THEME.radiusXl,
                padding: '22px',
                maxWidth: '410px',
                width: '100%',
                maxHeight: '90vh',
                overflowY: 'auto',
                boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
                fontFamily: THEME.font,
              }}
            >
              <h3
                style={{
                  fontSize: '16px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                  marginBottom: '4px',
                }}
              >
                📄 Download Official Timeline PDF
              </h3>

              <div
                style={{
                  fontSize: '11px',
                  color: textMuted,
                  marginBottom: '14px',
                  fontWeight: 600,
                }}
              >
                {employeeName || 'Employee'}
              </div>

              {/* MODE SWITCHER: Full Month vs Custom Dates */}
              <div
                style={{
                  display: 'flex',
                  gap: '4px',
                  padding: '4px',
                  background: dark ? 'rgba(255,255,255,0.04)' : '#F1F5F9',
                  borderRadius: THEME.radiusPill,
                  border: `1px solid ${border}`,
                  marginBottom: '14px',
                }}
              >
                {[
                  { key: 'month', label: '📊 Full Month' },
                  { key: 'custom', label: '📅 Custom Dates' },
                ].map((m) => {
                  const active = exportMode === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      disabled={generating}
                      onClick={() => setExportMode(m.key)}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: THEME.radiusPill,
                        border: 'none',
                        background: active
                          ? dark
                            ? '#1E293B'
                            : '#FFFFFF'
                          : 'transparent',
                        color: active ? THEME.primary : textSecondary,
                        fontWeight: active ? 800 : 600,
                        fontSize: '12px',
                        cursor: generating ? 'not-allowed' : 'pointer',
                        boxShadow: active ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                        fontFamily: THEME.font,
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {/* FULL MONTH SELECTOR */}
              {exportMode === 'month' && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '8px',
                    marginBottom: '14px',
                  }}
                >
                  <select
                    value={exportMonth}
                    onChange={(e) => setExportMonth(parseInt(e.target.value))}
                    disabled={generating}
                    style={{
                      width: '100%',
                      padding: '11px 12px',
                      borderRadius: THEME.radiusMd,
                      border: `1px solid ${border}`,
                      background: cardBg,
                      color: textPrimary,
                      fontSize: '13px',
                      fontWeight: 600,
                      fontFamily: THEME.font,
                      cursor: generating ? 'not-allowed' : 'pointer',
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
                    value={exportYear}
                    onChange={(e) => setExportYear(parseInt(e.target.value))}
                    disabled={generating}
                    style={{
                      width: '100%',
                      padding: '11px 12px',
                      borderRadius: THEME.radiusMd,
                      border: `1px solid ${border}`,
                      background: cardBg,
                      color: textPrimary,
                      fontSize: '13px',
                      fontWeight: 600,
                      fontFamily: THEME.font,
                      cursor: generating ? 'not-allowed' : 'pointer',
                      boxSizing: 'border-box',
                    }}
                  >
                    {Array.from(
                      { length: 5 },
                      (_, i) => new Date().getFullYear() - i
                    ).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* CUSTOM DATES MINI CALENDAR */}
              {exportMode === 'custom' && (
                <div
                  style={{
                    border: `1px solid ${border}`,
                    borderRadius: THEME.radiusLg,
                    padding: '12px',
                    marginBottom: '14px',
                    background: dark ? '#0F172A' : '#F8FAFC',
                  }}
                >
                  {/* Month Navigation */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '10px',
                    }}
                  >
                    <button
                      type="button"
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
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        border: `1px solid ${border}`,
                        background: cardBg,
                        color: textPrimary,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      ‹
                    </button>

                    <div
                      style={{
                        fontSize: '13px',
                        fontWeight: 800,
                        color: textPrimary,
                      }}
                    >
                      {getMonthName(calMonth)} {calYear}
                      {loadingCal && (
                        <span
                          style={{
                            fontSize: '10px',
                            color: textMuted,
                            marginLeft: '6px',
                          }}
                        >
                          …
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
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
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        border: `1px solid ${border}`,
                        background: cardBg,
                        color: textPrimary,
                        fontSize: '14px',
                        cursor: 'pointer',
                      }}
                    >
                      ›
                    </button>
                  </div>

                  {/* Weekday Headers */}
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
                        }}
                      >
                        {d}
                      </div>
                    ))}
                  </div>

                  {/* Calendar Cells with Green Activity Dots */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, 1fr)',
                      gap: '4px',
                    }}
                  >
                    {buildCalendarDays(calYear, calMonth).map((day, idx) => {
                      if (day === null) {
                        return <div key={idx} style={{ height: '34px' }} />;
                      }
                      const ds = dateStrFrom(calYear, calMonth, day);
                      const hasData = activityDates.has(ds);
                      const isSelected = selectedCustomDates.includes(ds);
                      const isTodayCell = ds === todayIST;
                      const isFuture = ds > todayIST;

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isFuture || generating}
                          onClick={() => toggleCustomDate(ds)}
                          style={{
                            height: '34px',
                            borderRadius: '9px',
                            border: isSelected
                              ? `1.5px solid ${THEME.primary}`
                              : isTodayCell
                              ? `1.5px solid ${THEME.blue}`
                              : `1px solid ${border}`,
                            background: isSelected
                              ? THEME.primary
                              : cardBg,
                            color: isFuture
                              ? textMuted
                              : isSelected
                              ? '#FFFFFF'
                              : textPrimary,
                            fontSize: '11px',
                            fontWeight: isSelected ? 800 : 600,
                            cursor: isFuture ? 'not-allowed' : 'pointer',
                            position: 'relative',
                            fontFamily: THEME.font,
                            padding: 0,
                            opacity: isFuture ? 0.35 : 1,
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
                                background: isSelected
                                  ? '#FFFFFF'
                                  : THEME.primary,
                              }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Selection Controls & Selected Count */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: '10px',
                      paddingTop: '8px',
                      borderTop: `1px solid ${border}`,
                      fontSize: '11px',
                    }}
                  >
                    <span style={{ fontWeight: 800, color: THEME.primary }}>
                      {selectedCustomDates.length} day
                      {selectedCustomDates.length === 1 ? '' : 's'} selected
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={selectAllActiveInMonth}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: THEME.blue,
                          fontWeight: 700,
                          fontSize: '11px',
                          cursor: 'pointer',
                          padding: 0,
                          fontFamily: THEME.font,
                        }}
                      >
                        Select Active
                      </button>
                      {selectedCustomDates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedCustomDates([])}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: THEME.red,
                            fontWeight: 700,
                            fontSize: '11px',
                            cursor: 'pointer',
                            padding: 0,
                            fontFamily: THEME.font,
                          }}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {generating && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: dark ? 'rgba(59,130,246,0.12)' : '#EFF6FF',
                    border: `1px solid ${THEME.blue}40`,
                    color: THEME.blue,
                    fontSize: '11px',
                    fontWeight: 700,
                    marginBottom: '14px',
                    textAlign: 'center',
                  }}
                >
                  ⏳ {progress || 'Working…'}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={generating}
                  style={{
                    flex: 1,
                    padding: '12px',
                    borderRadius: THEME.radiusMd,
                    border: `1px solid ${border}`,
                    background: 'transparent',
                    color: textSecondary,
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: generating ? 'not-allowed' : 'pointer',
                    fontFamily: THEME.font,
                    opacity: generating ? 0.5 : 1,
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={generatePDF}
                  disabled={
                    generating ||
                    (exportMode === 'custom' && selectedCustomDates.length === 0)
                  }
                  style={{
                    flex: 1,
                    padding: '12px',
                    borderRadius: THEME.radiusMd,
                    border: 'none',
                    background:
                      generating ||
                      (exportMode === 'custom' &&
                        selectedCustomDates.length === 0)
                        ? '#94A3B8'
                        : `linear-gradient(135deg, ${THEME.blue}, #2563EB)`,
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor:
                      generating ||
                      (exportMode === 'custom' &&
                        selectedCustomDates.length === 0)
                        ? 'not-allowed'
                        : 'pointer',
                    boxShadow: generating
                      ? 'none'
                      : '0 4px 14px rgba(59,130,246,0.35)',
                    fontFamily: THEME.font,
                    letterSpacing: '0.3px',
                  }}
                >
                  {generating
                    ? 'Generating…'
                    : exportMode === 'custom' && selectedCustomDates.length > 0
                    ? `Download (${selectedCustomDates.length}d)`
                    : 'Download PDF'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default TimelinePDFExporter;