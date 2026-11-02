// src/pages/admin/ExcelImport.jsx
import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';
import { getMonthName } from '../../utils/helpers';

export const ExcelImport = () => {
  const navigate = useNavigate();
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  // --- MODE STATE ---
  const [mode, setMode] = useState('import'); // 'import' or 'edit'

  // --- IMPORT STATE ---
  const [loading, setLoading] = useState(false);
  const [fileData, setFileData] = useState([]);
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef(null);

  // --- EDIT EXISTING STATE ---
  const _now = new Date();
  const [searchMonth, setSearchMonth] = useState(_now.getMonth() + 1);
  const [searchYear, setSearchYear] = useState(_now.getFullYear());
  const [existingData, setExistingData] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [deletedIds, setDeletedIds] = useState([]); // Track DB rows to delete

  // Modal state for editing
  const [editingIndex, setEditingIndex] = useState(null);
  const [editForm, setEditForm] = useState({});

  const pageBg = dark ? THEME.dark.bg : THEME.greenBg;
  const cardBg = dark ? THEME.dark.card : THEME.cardBg;
  const textPrimary = dark ? THEME.dark.text : THEME.text;
  const textSecondary = dark ? THEME.dark.textSecondary : THEME.textSecondary;
  const textMuted = dark ? THEME.dark.textMuted : THEME.textMuted;
  const border = dark ? THEME.dark.border : THEME.border;

  const cleanNum = (val) => {
    if (!val) return 0;
    const s = String(val).replace(/[₹,\s]/g, '');
    const n = Number(s);
    return isNaN(n) ? 0 : n;
  };

  const parseSmartMonth = (val) => {
    if (!val) return new Date().getMonth() + 1;
    const s = String(val).toLowerCase().trim();
    const num = parseInt(s, 10);
    if (!isNaN(num) && num >= 1 && num <= 12) return num;
    const months = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
    const match = s.match(/^[a-z]+/);
    if (match && months[match[0]]) return months[match[0]];
    return months[s] || new Date().getMonth() + 1;
  };

  const parseSmartYear = (val) => {
    if (!val) return new Date().getFullYear();
    const s = String(val).trim();
    const matches = s.match(/\d+/g);
    if (!matches) return new Date().getFullYear();
    for (let num of matches) {
      const n = parseInt(num, 10);
      if (n >= 2000 && n <= 2100) return n;
      if (n >= 20 && n < 100) return 2000 + n;
    }
    return new Date().getFullYear();
  };

  // ==========================================
  // MODE 1: EXCEL IMPORT LOGIC
  // ==========================================
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        
        const rawData = XLSX.utils.sheet_to_json(ws, { defval: "" });
        
        const mappedData = rawData.map((row, index) => {
          const excelEmpId = String(row["employee_id"] || row["Employee ID"] || "").trim();
          const excelName = String(row["Employee"] || row["employee"] || "").trim();

          if (!excelEmpId && !excelName) return null; 

          let month = parseSmartMonth(row["month"]);
          let year = parseSmartYear(row["year"]);

          return {
            _tempId: `new_${Date.now()}_${index}`,
            _isNew: true,
            doj: String(row["DOJ"] || row["doj"] || "").trim(),
            sr_no: cleanNum(row["SR No."] || row["sr_no"]),
            employee: excelName, 
            uan: String(row["UAN"] || row["uan"] || "").trim(),
            gross: cleanNum(row["Gross"] || row["gross"]),
            monthly_ctc: cleanNum(row["Monthly CTC"] || row["monthly_ctc"]),
            gross_salary: cleanNum(row["Gross Salary"] || row["gross_salary"]),
            basic_salary: cleanNum(row["Basic Salary"] || row["basic_salary"]),
            hra: cleanNum(row["H.R.A"] || row["hra"]),
            conveyance_allowance: cleanNum(row["Conveyance Allowance"] || row["conveyance_allowance"]),
            uniform_allowance: cleanNum(row["Uniform Allowance"] || row["uniform_allowance"]),
            medical_allowance: cleanNum(row["Medical Allowance"] || row["medical_allowance"]),
            oth_allowance: cleanNum(row["Oth. Allowance"] || row["oth_allowance"]),
            salary_payable: cleanNum(row["Salary payable"] || row["salary_payable"]),
            monthly_employee_pf: cleanNum(row["Monthly EmployeePF Contribution"] || row["monthly_employee_pf"]),
            vec_pf_govt: cleanNum(row["VEC PF Contribution + 1.00% Govt Charge (monthly)"] || row["vec_pf_govt"]),
            monthly_esic_employee: cleanNum(row["Monthly ESIC Employee"] || row["monthly_esic_employee"]),
            monthly_vec_esic: cleanNum(row["Monthly VEC ESIC"] || row["monthly_vec_esic"]),
            professional_tax: cleanNum(row["Professional Tax"] || row["professional_tax"]),
            tds: cleanNum(row["TDS"] || row["tds"]),
            sal_adv: cleanNum(row["Sal. Adv."] || row["sal_adv"]),
            oth_dedn_bonus: cleanNum(row["Oth. Dedn and Bonus (-VE)"] || row["oth_dedn_bonus"]),
            tot_dedn: cleanNum(row["Tot. Dedn."] || row["tot_dedn"]),
            add_less_prev_diff: cleanNum(row["ADD/LESS PREVIOUS DIFF"] || row["add_less_prev_diff"]),
            net_salary: cleanNum(row["Net Salary"] || row["net_salary"]),
            remark: String(row["Remark"] || row["remark"] || "").trim(),
            employee_id: excelEmpId, 
            month: month,
            year: year
          };
        }).filter(row => row !== null);

        if (mappedData.length === 0) {
          toast.error("No rows found. Ensure the 'Employee' column has data.");
          setFileData([]);
        } else {
          setFileData(mappedData);
          toast.success(`Loaded ${mappedData.length} rows successfully!`);
        }
      } catch (err) {
        console.error(err);
        toast.error("Failed to read the file.");
      }
    };

    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  const handleImport = async () => {
    if (fileData.length === 0) return;
    setLoading(true);

    try {
      const dataToUpload = fileData.map(({ _tempId, _isNew, ...rest }) => rest);
      
      const { error } = await supabase.from('salary_slips').insert(dataToUpload);
      if (error) throw error;
      
      toast.success(`Imported ${fileData.length} salary slips successfully!`);
      setFileData([]);
      setFileName('');
      navigate('/admin');
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to import data');
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // MODE 2: EDIT EXISTING DB LOGIC
  // ==========================================
  const handleSearchExisting = async () => {
    setFetching(true);
    setHasSearched(true);
    setDeletedIds([]);
    
    try {
      const { data, error } = await supabase
        .from('salary_slips')
        .select('*')
        .eq('month', searchMonth)
        .eq('year', searchYear)
        .order('employee', { ascending: true });

      if (error) throw error;

      if (data.length === 0) {
        toast.error(`No records found for ${getMonthName(searchMonth)} ${searchYear}`);
        setExistingData([]);
      } else {
        const formatted = data.map(row => ({
          ...row,
          _tempId: row.id, 
          _isNew: false
        }));
        setExistingData(formatted);
        toast.success(`Found ${data.length} records!`);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch records');
    } finally {
      setFetching(false);
    }
  };

  const handleUpdateExisting = async () => {
    if (existingData.length === 0 && deletedIds.length === 0) return;
    setLoading(true);

    try {
      if (deletedIds.length > 0) {
        const { error: delError } = await supabase
          .from('salary_slips')
          .delete()
          .in('id', deletedIds);
        if (delError) throw delError;
      }

      const updates = existingData.map(async (row) => {
        const { _tempId, _isNew, id, ...rest } = row;
        const { error } = await supabase
          .from('salary_slips')
          .update(rest)
          .eq('id', id);
        if (error) throw error;
      });

      await Promise.all(updates);

      toast.success(`Successfully updated ${existingData.length} records and deleted ${deletedIds.length} records!`);
      
      setExistingData([]);
      setDeletedIds([]);
      setHasSearched(false);
      navigate('/admin');
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to update database');
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // SHARED EDIT / DELETE LOGIC
  // ==========================================
  const getActiveList = () => (mode === 'import' ? fileData : existingData);

  const openEditModal = (index) => {
    setEditingIndex(index);
    setEditForm({ ...getActiveList()[index] });
  };

  const closeEditModal = () => {
    setEditingIndex(null);
    setEditForm({});
  };

  const handleEditChange = (field, value) => {
    setEditForm(prev => ({ ...prev, [field]: value }));
  };

  const saveEdit = () => {
    const list = [...getActiveList()];
    const originalRow = list[editingIndex];
    list[editingIndex] = { ...editForm, _tempId: originalRow._tempId, _isNew: originalRow._isNew };
    
    if (mode === 'import') setFileData(list);
    else setExistingData(list);
    
    closeEditModal();
    toast.success('Row updated locally');
  };

  const handleDelete = (index) => {
    const confirm = window.confirm('Are you sure you want to delete this row?');
    if (!confirm) return;
    
    const list = getActiveList();
    const rowToDelete = list[index];

    if (mode === 'import') {
      setFileData(fileData.filter((_, i) => i !== index));
    } else {
      if (!rowToDelete._isNew) {
        setDeletedIds(prev => [...prev, rowToDelete.id]);
      }
      setExistingData(existingData.filter((_, i) => i !== index));
    }
    toast.success('Row removed');
  };

  return (
    <div style={{ maxWidth: '480px', margin: '0 auto', minHeight: '100vh', backgroundColor: pageBg, paddingBottom: '120px', fontFamily: THEME.font }}>
      
      {/* HEADER */}
      <div style={{ padding: '20px 16px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #3B82F6, #2563EB)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 12px rgba(59,130,246,0.3)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
              <polyline points="10 9 9 9 8 9"></polyline>
            </svg>
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 900, color: textPrimary, margin: 0, letterSpacing: '-0.5px' }}>Salary Data</h2>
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

      {/* MODE TOGGLE */}
      <div style={{ padding: '0 16px 16px', display: 'flex', background: dark ? 'rgba(255,255,255,0.05)' : '#F1F5F9', margin: '0 16px 16px', borderRadius: 12, padding: 4 }}>
        <button 
          onClick={() => { setMode('import'); setHasSearched(false); }}
          style={{ flex: 1, padding: '10px', borderRadius: 8, border: 'none', background: mode === 'import' ? cardBg : 'transparent', color: mode === 'import' ? textPrimary : textMuted, fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: mode === 'import' ? THEME.shadowSm : 'none', transition: 'all 0.2s' }}
        >
          Upload New Excel
        </button>
        <button 
          onClick={() => { setMode('edit'); setFileData([]); }}
          style={{ flex: 1, padding: '10px', borderRadius: 8, border: 'none', background: mode === 'edit' ? cardBg : 'transparent', color: mode === 'edit' ? textPrimary : textMuted, fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: mode === 'edit' ? THEME.shadowSm : 'none', transition: 'all 0.2s' }}
        >
          Edit Previous Data
        </button>
      </div>

      {/* ========================================== */}
      {/* MODE 1: IMPORT UI */}
      {/* ========================================== */}
      {mode === 'import' && (
        <>
          <div style={{ padding: '0 16px 16px' }}>
            <div 
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `2px dashed ${fileData.length > 0 ? THEME.primary : dark ? 'rgba(255,255,255,0.2)' : '#CBD5E1'}`,
                borderRadius: THEME.radiusXl, padding: '32px 20px', textAlign: 'center',
                background: fileData.length > 0 ? (dark ? 'rgba(16,185,129,0.05)' : '#ECFDF5') : cardBg, 
                cursor: 'pointer', position: 'relative', transition: 'all 0.3s ease',
                boxShadow: fileData.length > 0 ? '0 4px 12px rgba(16,185,129,0.1)' : THEME.shadowSm
              }}
            >
              <input type="file" accept=".csv, .xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} style={{ display: 'none' }} />
              
              <div style={{ width: 56, height: 56, borderRadius: '50%', background: fileData.length > 0 ? THEME.primary : (dark ? 'rgba(255,255,255,0.05)' : '#F1F5F9'), display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', transition: 'all 0.3s ease' }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke={fileData.length > 0 ? '#fff' : (dark ? '#94A3B8' : '#64748B')} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="17 8 12 3 7 8"></polyline>
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                </svg>
              </div>
              
              <div style={{ fontSize: 15, fontWeight: 800, color: textPrimary, marginBottom: 6 }}>
                {fileData.length > 0 ? 'Upload Another File' : 'Click to Upload Excel/CSV'}
              </div>
              <div style={{ fontSize: 12, color: textSecondary, fontWeight: 500 }}>
                {fileName ? `Selected: ${fileName}` : 'Supports .xlsx, .xls, and .csv'}
              </div>
            </div>
          </div>

          {fileData.length > 0 && (
            <div style={{ padding: '0 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ fontSize: 14, fontWeight: 800, color: textPrimary }}>Preview Data ({fileData.length})</h3>
                <button onClick={() => setFileData([])} style={{ background: 'none', border: 'none', color: THEME.red, fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>Clear All</button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
                {fileData.map((row, idx) => (
                  <div key={row._tempId} style={{ background: cardBg, border: `1px solid ${border}`, borderRadius: THEME.radiusLg, padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: dark ? THEME.shadowDarkSm : THEME.shadowSm }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <span style={{ fontSize: 15, fontWeight: 900, color: textPrimary }}>{row.employee}</span>
                        <span style={{ fontSize: 10, background: 'rgba(59, 130, 246, 0.15)', color: '#3B82F6', padding: '3px 8px', borderRadius: 6, fontWeight: 800, letterSpacing: '0.5px' }}>{row.employee_id}</span>
                      </div>
                      <div style={{ fontSize: 13, color: textSecondary, display: 'flex', gap: 12, fontWeight: 500 }}>
                        <span>Net: <strong style={{ color: THEME.primary }}>₹{row.net_salary}</strong></span>
                        <span>Month: <strong style={{ color: textPrimary }}>{row.month}/{row.year}</strong></span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => openEditModal(idx)} style={{ width: 38, height: 38, borderRadius: 12, border: 'none', background: 'rgba(59, 130, 246, 0.1)', color: '#3B82F6', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                      </button>
                      <button onClick={() => handleDelete(idx)} style={{ width: 38, height: 38, borderRadius: 12, border: 'none', background: 'rgba(239, 68, 68, 0.1)', color: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button onClick={handleImport} disabled={loading} style={{ width: '100%', padding: '16px', borderRadius: 14, border: 'none', background: loading ? '#94A3B8' : 'linear-gradient(135deg, #10B981 0%, #059669 100%)', color: '#fff', fontWeight: 800, fontSize: 15, boxShadow: loading ? 'none' : '0 8px 20px rgba(16,185,129,0.3)', cursor: loading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {loading ? '⏳ Importing...' : `⬆ Upload ${fileData.length} Slips to Database`}
              </button>
            </div>
          )}
        </>
      )}

      {/* ========================================== */}
      {/* MODE 2: EDIT EXISTING UI */}
      {/* ========================================== */}
      {mode === 'edit' && (
        <div style={{ padding: '0 16px' }}>
          <div style={{ background: cardBg, borderRadius: THEME.radiusXl, padding: '20px', border: `1px solid ${border}`, marginBottom: 16, boxShadow: THEME.shadowSm }}>
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: textMuted, marginBottom: 6, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Month</label>
                <select value={searchMonth} onChange={e => setSearchMonth(parseInt(e.target.value))} style={{ width: '100%', padding: '12px', borderRadius: 12, border: `1px solid ${border}`, background: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', color: textPrimary, fontWeight: 600, fontSize: 14, outline: 'none', cursor: 'pointer', appearance: 'none' }}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map(m => <option key={m} value={m}>{getMonthName(m)}</option>)}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: textMuted, marginBottom: 6, letterSpacing: '0.5px', textTransform: 'uppercase' }}>Year</label>
                <select value={searchYear} onChange={e => setSearchYear(parseInt(e.target.value))} style={{ width: '100%', padding: '12px', borderRadius: 12, border: `1px solid ${border}`, background: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', color: textPrimary, fontWeight: 600, fontSize: 14, outline: 'none', cursor: 'pointer', appearance: 'none' }}>
                  {[_now.getFullYear(), _now.getFullYear() - 1, _now.getFullYear() - 2].map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
            <button onClick={handleSearchExisting} disabled={fetching} style={{ width: '100%', padding: '14px', borderRadius: 12, border: 'none', background: fetching ? '#94A3B8' : 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)', color: '#fff', fontWeight: 800, fontSize: 14, cursor: fetching ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {fetching ? 'Searching...' : '🔍 Search Database'}
            </button>
          </div>

          {hasSearched && existingData.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ fontSize: 14, fontWeight: 800, color: textPrimary }}>Found {existingData.length} Records</h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
                {existingData.map((row, idx) => (
                  <div key={row._tempId} style={{ background: cardBg, border: `1px solid ${border}`, borderRadius: THEME.radiusLg, padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: dark ? THEME.shadowDarkSm : THEME.shadowSm }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <span style={{ fontSize: 15, fontWeight: 900, color: textPrimary }}>{row.employee}</span>
                        <span style={{ fontSize: 10, background: 'rgba(59, 130, 246, 0.15)', color: '#3B82F6', padding: '3px 8px', borderRadius: 6, fontWeight: 800, letterSpacing: '0.5px' }}>{row.employee_id}</span>
                      </div>
                      <div style={{ fontSize: 13, color: textSecondary, display: 'flex', gap: 12, fontWeight: 500 }}>
                        <span>Net: <strong style={{ color: THEME.primary }}>₹{row.net_salary}</strong></span>
                        <span>Month: <strong style={{ color: textPrimary }}>{row.month}/{row.year}</strong></span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => openEditModal(idx)} style={{ width: 38, height: 38, borderRadius: 12, border: 'none', background: 'rgba(59, 130, 246, 0.1)', color: '#3B82F6', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                      </button>
                      <button onClick={() => handleDelete(idx)} style={{ width: 38, height: 38, borderRadius: 12, border: 'none', background: 'rgba(239, 68, 68, 0.1)', color: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button onClick={handleUpdateExisting} disabled={loading} style={{ width: '100%', padding: '16px', borderRadius: 14, border: 'none', background: loading ? '#94A3B8' : 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', color: '#fff', fontWeight: 800, fontSize: 15, boxShadow: loading ? 'none' : '0 8px 20px rgba(245,158,11,0.3)', cursor: loading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {loading ? '⏳ Saving...' : `💾 Save All Changes to Database`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* EDIT MODAL (Shared for both modes) */}
      {editingIndex !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: cardBg, borderRadius: THEME.radiusXl, padding: 24, maxWidth: 400, width: '100%', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 900, color: textPrimary, margin: 0 }}>Edit Record</h3>
              <button onClick={closeEditModal} style={{ background: 'rgba(0,0,0,0.05)', border: 'none', width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: textSecondary }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 24 }}>
              {[
                { label: 'Employee Name', key: 'employee', type: 'text' },
                { label: 'Employee ID', key: 'employee_id', type: 'text' },
                                { label: 'Net Salary (₹)', key: 'net_salary', type: 'number' },
                { label: 'Gross Salary (₹)', key: 'gross_salary', type: 'number' },
                { label: 'Month', key: 'month', type: 'number' },
                { label: 'Year', key: 'year', type: 'number' },
                { label: 'Remark', key: 'remark', type: 'text' },
              ].map((field) => (
                <div key={field.key}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 800, color: textMuted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{field.label}</label>
                  <input 
                    type={field.type} 
                    value={editForm[field.key] || ''} 
                    onChange={(e) => handleEditChange(field.key, field.type === 'number' ? cleanNum(e.target.value) : e.target.value)}
                    style={{ 
                      width: '100%', padding: '12px 14px', borderRadius: 12, 
                      border: `1px solid ${border}`, background: dark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', 
                      color: textPrimary, fontSize: 14, boxSizing: 'border-box', outline: 'none',
                      fontWeight: 600
                    }}
                  />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={closeEditModal} style={{ flex: 1, padding: '14px', borderRadius: 12, border: `1px solid ${border}`, background: 'transparent', color: textSecondary, fontWeight: 800, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveEdit} style={{ flex: 1, padding: '14px', borderRadius: 12, border: 'none', background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)', color: '#FFF', fontWeight: 800, cursor: 'pointer', boxShadow: '0 4px 14px rgba(59,130,246,0.3)' }}>Save Changes</button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default ExcelImport;