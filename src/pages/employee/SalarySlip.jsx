// src/pages/employee/SalarySlip.jsx
import React, { useState, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { getMonthName } from '../../utils/helpers';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import { SalarySlipPDF } from '../../components/SalarySlipPDF';
import html2pdf from 'html2pdf.js';

export const EmployeeSalarySlip = () => {
  const { user } = useAuth();
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  const _now = new Date();
  const [month, setMonth] = useState(_now.getMonth() + 1);
  const [year, setYear] = useState(_now.getFullYear());
  
  const [slipData, setSlipData] = useState(null);
  const [loading, setLoading] = useState(false);
  const pdfRef = useRef();

  const pageBg = dark ? THEME.dark.bg : THEME.greenBg;
  const cardBg = dark ? THEME.dark.card : THEME.cardBg;
  const textPrimary = dark ? THEME.dark.text : THEME.text;
  const textSecondary = dark ? THEME.dark.textSecondary : THEME.textSecondary;
  const textMuted = dark ? THEME.dark.textMuted : THEME.textMuted;
  const border = dark ? THEME.dark.border : THEME.border;

  const handleFetch = async () => {
    setLoading(true);
    setSlipData(null);

    try {
      const { data, error } = await supabase
        .from('salary_slips')
        .select('*')
        .or(`employee_id.eq."${user?.employee_id}",employee.eq."${user?.name}"`)
        .eq('month', month)
        .eq('year', year)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        toast.error(`No salary slip found for ${getMonthName(month)} ${year}`);
      } else {
        setSlipData(data);
        toast.success("Salary slip loaded successfully!");
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch salary slip');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!slipData) return;
    
    const element = pdfRef.current;
    const opt = {
      margin: 10,
      filename: `SalarySlip_${slipData.year}_${slipData.month}.pdf`,
      image: { type: 'jpeg', quality: 1 },
      html2canvas: { scale: 2, useCORS: true, scrollY: 0, windowWidth: 800 },
      jsPDF: { unit: 'px', format: [820, element.offsetHeight + 40], orientation: 'portrait' }
    };

    toast.promise(html2pdf().set(opt).from(element).save(), {
      loading: 'Generating PDF...',
      success: 'Downloaded!',
      error: 'Failed to generate PDF'
    });
  };

  return (
    <div style={{ maxWidth: '480px', margin: '0 auto', minHeight: '100vh', backgroundColor: pageBg, paddingBottom: '120px', fontFamily: THEME.font }}>
      
      {/* HEADER */}
      <div style={{ padding: '20px 16px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #10B981, #059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(16,185,129,0.3)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 900, color: textPrimary, margin: 0, letterSpacing: '-0.5px' }}>My Salary Slip</h2>
        </div>
        <button 
          onClick={toggleDark} 
          style={{ 
            width: 40, height: 40, borderRadius: '50%', border: 'none', 
            background: dark ? 'rgba(255,255,255,0.08)' : '#FEF3C7', 
            cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(245,158,11,0.2)', fontSize: 16
          }}
        >
          {dark ? '☀️' : '🌙'}
        </button>
      </div>

      {/* FILTER CARD */}
      <div style={{ padding: '0 16px 16px' }}>
        <div 
          style={{ 
            background: cardBg, 
            borderRadius: THEME.radiusXl, 
            border: `1px solid ${border}`, 
            padding: '20px',
            boxShadow: dark ? THEME.shadowDark : THEME.shadowSm
          }}
        >
          <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: textMuted, marginBottom: 6, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Month</label>
              <div style={{ position: 'relative' }}>
                <select 
                  value={month} 
                  onChange={e => setMonth(parseInt(e.target.value))} 
                  style={{ 
                    width: '100%', padding: '14px 16px', borderRadius: 14, 
                    border: `1px solid ${border}`, background: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', 
                    color: textPrimary, fontWeight: 600, fontSize: 14,
                    outline: 'none', cursor: 'pointer', appearance: 'none',
                    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
                  }}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                    <option key={m} value={m}>{getMonthName(m)}</option>
                  ))}
                </select>
                <svg style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={textMuted} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg>
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: textMuted, marginBottom: 6, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Year</label>
              <div style={{ position: 'relative' }}>
                <select 
                  value={year} 
                  onChange={e => setYear(parseInt(e.target.value))} 
                  style={{ 
                    width: '100%', padding: '14px 16px', borderRadius: 14, 
                    border: `1px solid ${border}`, background: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', 
                    color: textPrimary, fontWeight: 600, fontSize: 14,
                    outline: 'none', cursor: 'pointer', appearance: 'none',
                    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
                  }}
                >
                  {[_now.getFullYear(), _now.getFullYear() - 1, _now.getFullYear() - 2].map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
                <svg style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={textMuted} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg>
              </div>
            </div>
          </div>

          <button 
            onClick={handleFetch} 
            disabled={loading} 
            style={{ 
              width: '100%', padding: '16px', borderRadius: 14, border: 'none', 
              background: loading ? '#94A3B8' : 'linear-gradient(135deg, #10B981 0%, #059669 100%)', 
              color: '#fff', fontWeight: 800, fontSize: 15,
              boxShadow: loading ? 'none' : '0 8px 20px rgba(16,185,129,0.3)',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              transition: 'all 0.2s ease'
            }}
          >
            {loading ? (
              <>
                <div style={{ width: 18, height: 18, borderRadius: '50%', border: '2px solid #fff', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
                Searching...
              </>
            ) : (
              <>🔍 View Salary Slip</>
            )}
          </button>
        </div>
      </div>

      {/* RESULT & PDF PREVIEW */}
      {slipData && (
        <div style={{ padding: '0 16px' }}>
          
          <button 
            onClick={handleDownloadPDF} 
            style={{ 
              width: '100%', padding: '16px', borderRadius: 14, border: 'none', 
              background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)', 
              color: '#fff', fontWeight: 800, fontSize: 15, marginBottom: 16,
              boxShadow: '0 8px 20px rgba(59,130,246,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              cursor: 'pointer', transition: 'transform 0.1s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
            onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download PDF
          </button>

          {/* PDF PREVIEW BOX */}
          <div 
            style={{ 
              overflowX: 'auto', 
              paddingBottom: 0, 
              background: dark ? '#0F172A' : '#F1F5F9', 
              borderRadius: THEME.radiusLg, 
              border: `1px solid ${border}`,
              padding: 12,
              boxShadow: dark ? THEME.shadowDarkSm : THEME.shadowSm
            }}
          >
             <div style={{ width: '800px', transform: 'scale(0.5)', transformOrigin: 'top left', margin: '0 auto' }}>
                <div style={{ width: '800px' }}>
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