// src/pages/employee/SalarySlip.jsx
//
// Vision Earth HRMS — Executive Employee Salary Slip Page
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ Auto-loads available payslips + one-tap Recent Payslip Pills
// ✅ Native mobile Net Take-Home Pay Hero Card with Privacy Mask Toggle (👁️) & collapsible breakdown
// ✅ Year-to-Date (YTD) Gross, Deductions & Net Paid summary
// ✅ Responsive auto-fitted Official Payslip Document (fits 100% edge-to-edge with zero clipping or collapse toggle)

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import { SalarySlipPDF } from '../../components/SalarySlipPDF';
import html2pdf from 'html2pdf.js';

// Flexible field extractor to safely support any column naming in salary_slips
const pickNum = (obj, keys) => {
  if (!obj) return 0;
  for (const k of keys) {
    const val = obj[k];
    if (val !== undefined && val !== null && val !== '' && !isNaN(Number(val))) {
      return Number(val);
    }
  }
  return 0;
};

const formatINR = (amount, hidden = false) => {
  if (hidden) return '₹ •••••';
  const num = Number(amount) || 0;
  return `₹ ${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

export const EmployeeSalarySlip = () => {
  const { user } = useAuth();
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  const _now = new Date();
  const [month, setMonth] = useState(_now.getMonth() + 1);
  const [year, setYear] = useState(_now.getFullYear());

  const [allSlips, setAllSlips] = useState([]);
  const [slipData, setSlipData] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Privacy mask & breakdown toggle
  const [hideAmounts, setHideAmounts] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(true);

  // Auto-fit measurement refs for the 800px SalarySlipPDF sheet
  const pdfRef = useRef(null);
  const previewContainerRef = useRef(null);
  const [previewDims, setPreviewDims] = useState({ scale: 0.46, height: 520 });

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
  // DYNAMICALLY FIT 800px PDF SHEET TO CONTAINER WIDTH
  // ============================================
  useEffect(() => {
    if (!slipData) return;

    const updateDimensions = () => {
      const container = previewContainerRef.current;
      const sheet = pdfRef.current;
      if (!container || !sheet) return;

      const availableWidth = container.clientWidth;
      const naturalWidth = 800;
      const naturalHeight = sheet.offsetHeight || sheet.scrollHeight || 1100;
      const nextScale = Math.min(1, availableWidth / naturalWidth);

      setPreviewDims({
        scale: nextScale,
        height: Math.ceil(naturalHeight * nextScale),
      });
    };

    updateDimensions();
    const rafId = requestAnimationFrame(updateDimensions);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateDimensions);
      if (previewContainerRef.current) observer.observe(previewContainerRef.current);
      if (pdfRef.current) observer.observe(pdfRef.current);
    }
    window.addEventListener('resize', updateDimensions);

    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', updateDimensions);
    };
  }, [slipData]);

  // ============================================
  // AUTO-LOAD AVAILABLE PAYSLIPS ON MOUNT
  // ============================================
  const loadAvailableSlips = useCallback(async () => {
    if (!user?.employee_id && !user?.name) {
      setInitialLoading(false);
      return;
    }

    try {
      setInitialLoading(true);
      const filters = [];
      if (user?.employee_id) filters.push(`employee_id.eq."${user.employee_id}"`);
      if (user?.name) filters.push(`employee.eq."${user.name}"`);

      const { data, error } = await supabase
        .from('salary_slips')
        .select('*')
        .or(filters.join(','))
        .order('year', { ascending: false })
        .order('month', { ascending: false });

      if (error) throw error;

      const list = data || [];
      setAllSlips(list);

      if (list.length > 0) {
        setSlipData(list[0]);
        setMonth(Number(list[0].month));
        setYear(Number(list[0].year));
      }
    } catch (err) {
      console.error('Error loading salary slips:', err);
    } finally {
      setInitialLoading(false);
    }
  }, [user?.employee_id, user?.name]);

  useEffect(() => {
    loadAvailableSlips();
  }, [loadAvailableSlips]);

  // ============================================
  // FETCH SPECIFIC MONTH / YEAR SLIP
  // ============================================
  const handleFetch = async (targetMonth = month, targetYear = year, silent = false) => {
    const cached = allSlips.find(
      (s) => Number(s.month) === Number(targetMonth) && Number(s.year) === Number(targetYear)
    );
    if (cached) {
      setSlipData(cached);
      if (!silent) toast.success(`Loaded ${getMonthName(targetMonth)} ${targetYear} slip`);
      return;
    }

    setLoading(true);
    setSlipData(null);

    try {
      const filters = [];
      if (user?.employee_id) filters.push(`employee_id.eq."${user.employee_id}"`);
      if (user?.name) filters.push(`employee.eq."${user.name}"`);

      const { data, error } = await supabase
        .from('salary_slips')
        .select('*')
        .or(filters.join(','))
        .eq('month', targetMonth)
        .eq('year', targetYear)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        toast.error(`No salary slip found for ${getMonthName(targetMonth)} ${targetYear}`);
      } else {
        setSlipData(data);
        setAllSlips((prev) => {
          const exists = prev.some((p) => p.id === data.id);
          return exists ? prev : [data, ...prev];
        });
        if (!silent) toast.success('Salary slip loaded successfully!');
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch salary slip');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectQuickPill = (slip) => {
    const m = Number(slip.month);
    const y = Number(slip.year);
    setMonth(m);
    setYear(y);
    setSlipData(slip);
  };

  // ============================================
  // PARSE EARNINGS, DEDUCTIONS & YTD METRICS
  // ============================================
  const parsedSlip = useMemo(() => {
    if (!slipData) return null;

    const basic = pickNum(slipData, ['basic', 'basic_salary', 'basic_pay']);
    const hra = pickNum(slipData, ['hra', 'house_rent_allowance']);
    const conveyance = pickNum(slipData, ['conveyance', 'conveyance_allowance', 'ta']);
    const special = pickNum(slipData, ['special_allowance', 'other_allowance', 'allowances', 'bonus', 'oth_allowance']);
    const medical = pickNum(slipData, ['medical', 'medical_allowance']);
    const uniform = pickNum(slipData, ['uniform', 'uniform_allowance']);

    const pf = pickNum(slipData, ['pf', 'epf', 'provident_fund', 'employee_pf']);
    const pt = pickNum(slipData, ['pt', 'professional_tax', 'prof_tax']);
    const tds = pickNum(slipData, ['tds', 'income_tax', 'tax']);
    const esic = pickNum(slipData, ['esic', 'esi', 'employee_esic']);
    const lop = pickNum(slipData, ['lop_deduction', 'lop_amount', 'leave_deduction']);
    const otherDed = pickNum(slipData, ['other_deductions', 'advance', 'loan']);

    const componentEarningsSum = basic + hra + conveyance + special + medical + uniform;
    const gross =
      pickNum(slipData, ['gross_salary', 'gross_earnings', 'total_earnings', 'gross']) ||
      componentEarningsSum;

    const componentDeductionsSum = pf + pt + tds + esic + lop + otherDed;
    const deductions =
      pickNum(slipData, ['total_deductions', 'deductions']) || componentDeductionsSum;

    const net =
      pickNum(slipData, ['net_salary', 'net_pay', 'net_payable', 'take_home', 'net']) ||
      Math.max(0, gross - deductions);

    const paidDays = pickNum(slipData, ['paid_days', 'present_days', 'payable_days', 'working_days']);
    const totalDays =
      pickNum(slipData, ['total_days', 'month_days', 'calendar_days']) ||
      new Date(Number(slipData.year), Number(slipData.month), 0).getDate();
    const lopDays = pickNum(slipData, ['lop_days', 'unpaid_days', 'absent_days']);

    const earningsRows = [
      { label: 'Basic Salary', value: basic },
      { label: 'House Rent Allowance (HRA)', value: hra },
      { label: 'Uniform Allowance', value: uniform },
      { label: 'Medical Allowance', value: medical },
      { label: 'Conveyance Allowance', value: conveyance },
      { label: 'Special / Other Allowances', value: special },
    ].filter((r) => r.value > 0);

    const deductionRows = [
      { label: 'Provident Fund (PF)', value: pf },
      { label: 'Professional Tax (PT)', value: pt },
      { label: 'TDS / Income Tax', value: tds },
      { label: 'ESIC', value: esic },
      { label: 'Loss of Pay (LOP)', value: lop },
      { label: 'Other Deductions', value: otherDed },
    ].filter((r) => r.value > 0);

    return {
      gross,
      deductions,
      net,
      paidDays,
      totalDays,
      lopDays,
      earningsRows,
      deductionRows,
    };
  }, [slipData]);

  // Year-to-Date (YTD) totals for the currently selected year
  const ytdStats = useMemo(() => {
    const yearSlips = allSlips.filter((s) => Number(s.year) === Number(year));
    if (yearSlips.length === 0) return null;

    let ytdGross = 0;
    let ytdDeductions = 0;
    let ytdNet = 0;

    yearSlips.forEach((s) => {
      const g = pickNum(s, ['gross_salary', 'gross_earnings', 'total_earnings', 'gross']);
      const d = pickNum(s, ['total_deductions', 'deductions']);
      const n =
        pickNum(s, ['net_salary', 'net_pay', 'net_payable', 'take_home', 'net']) ||
        Math.max(0, g - d);
      ytdGross += g;
      ytdDeductions += d;
      ytdNet += n;
    });

    return {
      count: yearSlips.length,
      ytdGross,
      ytdDeductions,
      ytdNet,
    };
  }, [allSlips, year]);

  // ============================================
  // PDF DOWNLOAD & NATIVE SHARE
  // ============================================
  const buildPdfOptions = (element) => ({
    margin: 10,
    filename: `SalarySlip_${getMonthName(slipData.month)}_${slipData.year}.pdf`,
    image: { type: 'jpeg', quality: 1 },
    html2canvas: { scale: 2, useCORS: true, scrollY: 0, windowWidth: 800 },
    jsPDF: {
      unit: 'px',
      format: [820, (element?.offsetHeight || 1050) + 40],
      orientation: 'portrait',
    },
  });

  const handleDownloadPDF = () => {
    if (!slipData || !pdfRef.current) return;
    const opt = buildPdfOptions(pdfRef.current);

    toast.promise(html2pdf().set(opt).from(pdfRef.current).save(), {
      loading: 'Generating PDF...',
      success: 'Salary slip downloaded!',
      error: 'Failed to generate PDF',
    });
  };

  const handleSharePDF = async () => {
    if (!slipData || !pdfRef.current) return;

    try {
      setSharing(true);
      const opt = buildPdfOptions(pdfRef.current);
      const pdfBlob = await html2pdf().set(opt).from(pdfRef.current).outputPdf('blob');
      const file = new File([pdfBlob], opt.filename, { type: 'application/pdf' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Salary Slip - ${getMonthName(slipData.month)} ${slipData.year}`,
          text: `Salary Slip for ${getMonthName(slipData.month)} ${slipData.year} — Vision EarthCare`,
          files: [file],
        });
      } else {
        await html2pdf().set(opt).from(pdfRef.current).save();
        toast.success('PDF downloaded — ready to attach & share!');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.error('Share failed:', err);
        toast.error('Could not share PDF');
      }
    } finally {
      setSharing(false);
    }
  };

  // ============================================
  // LOADING
  // ============================================
  if (initialLoading) {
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
            Loading payslips...
          </p>
        </div>
      </div>
    );
  }

  const selectStyle = {
    width: '100%',
    padding: '12px 34px 12px 14px',
    borderRadius: '13px',
    border: `1px solid ${border}`,
    background: surfaceBg,
    color: textPrimary,
    fontWeight: 700,
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
    appearance: 'none',
    fontFamily: THEME.font,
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
                  SALARY SLIP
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
                  PAYROLL & EARNINGS
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {/* Privacy Hide/Show Salary Toggle */}
              <button
                type="button"
                onClick={() => setHideAmounts((v) => !v)}
                title={hideAmounts ? 'Show salary amounts' : 'Hide salary amounts'}
                aria-label={hideAmounts ? 'Show salary amounts' : 'Hide salary amounts'}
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
                {hideAmounts ? '🙈' : '👁️'}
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

          {/* Bottom Subtitle & Selected Period Pill */}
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
              💰 View, share & download official payslips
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

      {/* ============================================
          ONE-TAP AVAILABLE PAYSLIP PILLS
         ============================================ */}
      {allSlips.length > 0 && (
        <div style={{ padding: '0 16px 12px' }}>
          <div
            style={{
              fontSize: '10.5px',
              fontWeight: 800,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.6px',
              marginBottom: '8px',
              paddingLeft: '2px',
            }}
          >
            Available Payslips ({allSlips.length})
          </div>
          <div
            style={{
              display: 'flex',
              gap: '7px',
              overflowX: 'auto',
              paddingBottom: '4px',
            }}
          >
            {allSlips.map((s, idx) => {
              const isSelected =
                Number(s.month) === Number(month) && Number(s.year) === Number(year);
              return (
                <button
                  key={s.id || idx}
                  type="button"
                  onClick={() => handleSelectQuickPill(s)}
                  style={{
                    padding: '7px 13px',
                    borderRadius: '999px',
                    border: `1px solid ${isSelected ? '#16A34A' : border}`,
                    background: isSelected
                      ? 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)'
                      : cardBg,
                    color: isSelected ? '#FFFFFF' : textSecondary,
                    fontSize: '11.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    boxShadow: isSelected
                      ? '0 4px 12px rgba(22, 163, 74, 0.28)'
                      : 'none',
                  }}
                >
                  {getMonthName(Number(s.month)).slice(0, 3)} {s.year}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================
          MONTH & YEAR SELECTOR CARD
         ============================================ */}
      <div style={{ padding: '0 16px 14px' }}>
        <div
          style={{
            background: cardBg,
            borderRadius: '20px',
            border: `1px solid ${border}`,
            padding: '16px',
            boxShadow: cardShadow,
          }}
        >
          <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
            <div style={{ flex: 1 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  marginBottom: '5px',
                  letterSpacing: '0.5px',
                  textTransform: 'uppercase',
                }}
              >
                Month
              </label>
              <div style={{ position: 'relative' }}>
                <select
                  value={month}
                  onChange={(e) => setMonth(parseInt(e.target.value, 10))}
                  style={selectStyle}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {getMonthName(m)}
                    </option>
                  ))}
                </select>
                <svg
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none',
                  }}
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={textMuted}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '10px',
                  fontWeight: 800,
                  color: textMuted,
                  marginBottom: '5px',
                  letterSpacing: '0.5px',
                  textTransform: 'uppercase',
                }}
              >
                Year
              </label>
              <div style={{ position: 'relative' }}>
                <select
                  value={year}
                  onChange={(e) => setYear(parseInt(e.target.value, 10))}
                  style={selectStyle}
                >
                  {[
                    _now.getFullYear(),
                    _now.getFullYear() - 1,
                    _now.getFullYear() - 2,
                  ].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <svg
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    pointerEvents: 'none',
                  }}
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={textMuted}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleFetch(month, year, false)}
            disabled={loading}
            style={{
              width: '100%',
              padding: '13px',
              borderRadius: '13px',
              border: 'none',
              background: loading
                ? '#64748B'
                : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
              color: '#FFFFFF',
              fontWeight: 800,
              fontSize: '13.5px',
              boxShadow: loading
                ? 'none'
                : '0 6px 16px rgba(22, 163, 74, 0.28)',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              fontFamily: THEME.font,
            }}
          >
            {loading ? 'Searching...' : '🔍 Load Selected Payslip'}
          </button>
        </div>
      </div>

      {/* ============================================
          MOBILE-FRIENDLY NET PAY SUMMARY & BREAKDOWN
         ============================================ */}
      {slipData && parsedSlip && (
        <div style={{ padding: '0 16px' }}>
          {/* Net Take-Home Pay Hero Card */}
          <div
            style={{
              background: cardBg,
              borderRadius: '22px',
              padding: '18px',
              border: `1px solid ${border}`,
              boxShadow: cardShadow,
              marginBottom: '12px',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                marginBottom: '14px',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#16A34A',
                    textTransform: 'uppercase',
                    letterSpacing: '0.6px',
                    marginBottom: '4px',
                  }}
                >
                  Net Take-Home Pay · {getMonthName(slipData.month)} {slipData.year}
                </div>
                <div
                  style={{
                    fontSize: '30px',
                    fontWeight: 900,
                    color: textPrimary,
                    letterSpacing: '-0.8px',
                    lineHeight: 1.1,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatINR(parsedSlip.net, hideAmounts)}
                </div>
              </div>

              {parsedSlip.paidDays > 0 && (
                <div
                  style={{
                    padding: '6px 10px',
                    borderRadius: '12px',
                    background: dark ? 'rgba(22, 163, 74, 0.14)' : '#F0FDF4',
                    border: '1px solid rgba(22, 163, 74, 0.28)',
                    textAlign: 'right',
                  }}
                >
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 900,
                      color: '#16A34A',
                    }}
                  >
                    {parsedSlip.paidDays}/{parsedSlip.totalDays}d
                  </div>
                  <div
                    style={{
                      fontSize: '9px',
                      fontWeight: 700,
                      color: textMuted,
                    }}
                  >
                    {parsedSlip.lopDays > 0 ? `${parsedSlip.lopDays} LOP` : 'Paid Days'}
                  </div>
                </div>
              )}
            </div>

            {/* Gross vs Deductions Mini-Split */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                padding: '12px',
                borderRadius: '14px',
                background: surfaceBg,
                border: `1px solid ${border}`,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: textMuted,
                    textTransform: 'uppercase',
                    marginBottom: '2px',
                  }}
                >
                  Gross Earnings
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: '#16A34A',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatINR(parsedSlip.gross, hideAmounts)}
                </div>
              </div>
              <div
                style={{
                  borderLeft: `1px solid ${border}`,
                  paddingLeft: '12px',
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: textMuted,
                    textTransform: 'uppercase',
                    marginBottom: '2px',
                  }}
                >
                  Total Deductions
                </div>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: '#EF4444',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatINR(parsedSlip.deductions, hideAmounts)}
                </div>
              </div>
            </div>

            {/* Collapsible Itemized Breakdown */}
            {(parsedSlip.earningsRows.length > 0 ||
              parsedSlip.deductionRows.length > 0) && (
              <div style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setShowBreakdown((v) => !v)}
                  style={{
                    width: '100%',
                    background: 'transparent',
                    border: 'none',
                    padding: '6px 0 2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: textSecondary,
                    fontSize: '11.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  <span>Salary Component Breakdown</span>
                  <span>{showBreakdown ? '▲ Hide' : '▼ Show'}</span>
                </button>

                {showBreakdown && (
                  <div
                    style={{
                      marginTop: '8px',
                      paddingTop: '10px',
                      borderTop: `1px dashed ${border}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                    }}
                  >
                    {parsedSlip.earningsRows.map((row, idx) => (
                      <div
                        key={`e-${idx}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          color: textSecondary,
                        }}
                      >
                        <span>{row.label}</span>
                        <span style={{ fontWeight: 700, color: textPrimary }}>
                          {formatINR(row.value, hideAmounts)}
                        </span>
                      </div>
                    ))}

                    {parsedSlip.deductionRows.map((row, idx) => (
                      <div
                        key={`d-${idx}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          color: textSecondary,
                        }}
                      >
                        <span>{row.label}</span>
                        <span style={{ fontWeight: 700, color: '#EF4444' }}>
                          - {formatINR(row.value, hideAmounts)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ============================================
              ACTION ROW: DOWNLOAD PDF + SHARE SLIP
             ============================================ */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.35fr 1fr',
              gap: '10px',
              marginBottom: '14px',
            }}
          >
            <button
              type="button"
              onClick={handleDownloadPDF}
              style={{
                padding: '14px',
                borderRadius: '14px',
                border: 'none',
                background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '13.5px',
                boxShadow: '0 8px 18px rgba(22, 163, 74, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                cursor: 'pointer',
                fontFamily: THEME.font,
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download PDF
            </button>

            <button
              type="button"
              onClick={handleSharePDF}
              disabled={sharing}
              style={{
                padding: '14px',
                borderRadius: '14px',
                border: `1px solid ${border}`,
                background: cardBg,
                color: textPrimary,
                fontWeight: 800,
                fontSize: '13.5px',
                boxShadow: cardShadow,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                cursor: sharing ? 'wait' : 'pointer',
                fontFamily: THEME.font,
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#0EA5E9"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              {sharing ? 'Preparing...' : 'Share Slip'}
            </button>
          </div>

          {/* ============================================
              YEAR-TO-DATE (YTD) EARNINGS SNAPSHOT
             ============================================ */}
          {ytdStats && (
            <div
              style={{
                background: cardBg,
                borderRadius: '18px',
                padding: '14px 16px',
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
                marginBottom: '14px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '10px',
                }}
              >
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    color: textSecondary,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}
                >
                  📈 {year} Year-to-Date ({ytdStats.count}{' '}
                  {ytdStats.count === 1 ? 'Slip' : 'Slips'})
                </span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '8px',
                }}
              >
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '11px',
                    background: surfaceBg,
                    border: `1px solid ${border}`,
                  }}
                >
                  <div style={{ fontSize: '9px', fontWeight: 700, color: textMuted }}>
                    YTD GROSS
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      color: textPrimary,
                      marginTop: '2px',
                    }}
                  >
                    {formatINR(ytdStats.ytdGross, hideAmounts)}
                  </div>
                </div>
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '11px',
                    background: surfaceBg,
                    border: `1px solid ${border}`,
                  }}
                >
                  <div style={{ fontSize: '9px', fontWeight: 700, color: textMuted }}>
                    YTD DED.
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#EF4444',
                      marginTop: '2px',
                    }}
                  >
                    {formatINR(ytdStats.ytdDeductions, hideAmounts)}
                  </div>
                </div>
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '11px',
                    background: surfaceBg,
                    border: `1px solid ${border}`,
                  }}
                >
                  <div style={{ fontSize: '9px', fontWeight: 700, color: textMuted }}>
                    YTD NET
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#16A34A',
                      marginTop: '2px',
                    }}
                  >
                    {formatINR(ytdStats.ytdNet, hideAmounts)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================
              OFFICIAL PAYSLIP DOCUMENT — AUTO-FITTED FULL VIEW (NO EXPAND/COLLAPSE)
             ============================================ */}
          <div
            style={{
              background: cardBg,
              borderRadius: '18px',
              border: `1px solid ${border}`,
              padding: '12px',
              boxShadow: cardShadow,
            }}
          >
            <div
              style={{
                padding: '2px 2px 10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: textPrimary,
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              <span>📄 Official Payslip Document</span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: textMuted,
                }}
              >
                {getMonthName(slipData.month)} {slipData.year}
              </span>
            </div>

            <div
              ref={previewContainerRef}
              style={{
                width: '100%',
                height: `${previewDims.height}px`,
                overflow: 'hidden',
                borderRadius: '10px',
                border: `1px solid ${border}`,
                background: '#FFFFFF',
                position: 'relative',
              }}
            >
              <div
                style={{
                  width: '800px',
                  transform: `scale(${previewDims.scale})`,
                  transformOrigin: 'top left',
                }}
              >
                <SalarySlipPDF ref={pdfRef} data={slipData} />
              </div>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default EmployeeSalarySlip;