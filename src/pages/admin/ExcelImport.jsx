// src/pages/admin/ExcelImport.jsx
//
// Vision Earth HRMS — Executive Salary Data Import & Editor
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ Case-insensitive deduplication on (employee_id, month, year) + skips empty ID rows (prevents ON CONFLICT error)
// ✅ Upserts cleanly on (employee_id, month, year) without crashing on existing slips
// ✅ Show All option in Edit Previous Data + Row Checkboxes + Select All + Bulk Delete Selected
// ✅ Batch Payroll Summary Strip (Total Slips, Total Gross, Total Net Payout) + Sample Template & Export

import React, { useState, useRef, useMemo } from 'react';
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
  const [showAllExisting, setShowAllExisting] = useState(false);
  const [existingData, setExistingData] = useState([]);
  const [fetching, setFetching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [deletedIds, setDeletedIds] = useState([]);

  // --- SELECTION & SEARCH STATE ---
  const [selectedIds, setSelectedIds] = useState([]);
  const [rowSearch, setRowSearch] = useState('');

  // Modal state for editing
  const [editingIndex, setEditingIndex] = useState(null);
  const [editForm, setEditForm] = useState({});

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

  const cleanNum = (val) => {
    if (!val && val !== 0) return 0;
    const s = String(val).replace(/[₹,\s]/g, '');
    const n = Number(s);
    return isNaN(n) ? 0 : n;
  };

  const parseSmartMonth = (val) => {
    if (!val) return new Date().getMonth() + 1;
    const s = String(val).toLowerCase().trim();
    const num = parseInt(s, 10);
    if (!isNaN(num) && num >= 1 && num <= 12) return num;
    const months = {
      jan: 1,
      january: 1,
      feb: 2,
      february: 2,
      mar: 3,
      march: 3,
      apr: 4,
      april: 4,
      may: 5,
      jun: 6,
      june: 6,
      jul: 7,
      july: 7,
      aug: 8,
      august: 8,
      sep: 9,
      september: 9,
      oct: 10,
      october: 10,
      nov: 11,
      november: 11,
      dec: 12,
      december: 12,
    };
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
  // NORMALIZED DEDUPLICATION HELPER
  // Prevents "ON CONFLICT DO UPDATE command cannot affect row a second time"
  // ==========================================
  const deduplicateSalaryRows = (rows) => {
    const dedupMap = new Map();
    let skippedMissingId = 0;
    let duplicateCount = 0;

    rows.forEach((row) => {
      const normalizedId = String(row.employee_id || '')
        .trim()
        .toUpperCase();
      const normalizedMonth = Number(row.month);
      const normalizedYear = Number(row.year);

      if (!normalizedId) {
        skippedMissingId += 1;
        return;
      }

      const key = `${normalizedId}__${normalizedMonth}__${normalizedYear}`;
      if (dedupMap.has(key)) {
        duplicateCount += 1;
      }

      dedupMap.set(key, {
        ...row,
        employee_id: normalizedId,
        month: normalizedMonth,
        year: normalizedYear,
      });
    });

    return {
      uniqueRows: Array.from(dedupMap.values()),
      skippedMissingId,
      duplicateCount,
    };
  };

  // ==========================================
  // DOWNLOAD SAMPLE EXCEL TEMPLATE (.xlsx)
  // ==========================================
  const handleDownloadSampleTemplate = () => {
    const sampleRow = [
      {
        'SR No.': 1,
        employee_id: 'EMP001',
        Employee: 'Sample Employee Name',
        DOJ: '20240101',
        UAN: '101000000000',
        month: _now.getMonth() + 1,
        year: _now.getFullYear(),
        Gross: 50000,
        'Monthly CTC': 52000,
        'Gross Salary': 50000,
        'Basic Salary': 25000,
        'H.R.A': 12500,
        'Conveyance Allowance': 1600,
        'Uniform Allowance': 2000,
        'Medical Allowance': 1250,
        'Oth. Allowance': 7650,
        'Salary payable': 50000,
        'Monthly EmployeePF Contribution': 1800,
        'VEC PF Contribution + 1.00% Govt Charge (monthly)': 1950,
        'Monthly ESIC Employee': 0,
        'Monthly VEC ESIC': 0,
        'Professional Tax': 200,
        TDS: 1500,
        'Sal. Adv.': 0,
        'Oth. Dedn and Bonus (-VE)': 0,
        'Tot. Dedn.': 3500,
        'ADD/LESS PREVIOUS DIFF': 0,
        'Net Salary': 46500,
        Remark: '',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(sampleRow);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SalarySlips');
    XLSX.writeFile(wb, 'VEC_Salary_Import_Template.xlsx');
    toast.success('Sample Excel template downloaded!');
  };

  // ==========================================
  // EXPORT CURRENT LIST TO EXCEL (.xlsx)
  // ==========================================
  const handleExportCurrentList = () => {
    const activeList = mode === 'import' ? fileData : existingData;
    if (activeList.length === 0) {
      toast.error('No records to export');
      return;
    }

    const cleanRows = activeList.map(
      ({ _tempId, _isNew, id, created_at, ...rest }) => rest
    );
    const ws = XLSX.utils.json_to_sheet(cleanRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SalaryData');
    const suffix = showAllExisting ? 'All' : `${searchMonth}_${searchYear}`;
    XLSX.writeFile(wb, `VEC_SalaryData_${suffix}.xlsx`);
    toast.success(`Exported ${cleanRows.length} records to Excel!`);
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

        const rawData = XLSX.utils.sheet_to_json(ws, { defval: '' });

        const mappedData = rawData
          .map((row, index) => {
            const excelEmpId = String(
              row['employee_id'] || row['Employee ID'] || ''
            )
              .trim()
              .toUpperCase();
            const excelName = String(
              row['Employee'] || row['employee'] || ''
            ).trim();

            if (!excelEmpId && !excelName) return null;

            const month = parseSmartMonth(row['month']);
            const year = parseSmartYear(row['year']);

            return {
              _tempId: `new_${Date.now()}_${index}`,
              _isNew: true,
              doj: String(row['DOJ'] || row['doj'] || '').trim(),
              sr_no: cleanNum(row['SR No.'] || row['sr_no']),
              employee: excelName,
              uan: String(row['UAN'] || row['uan'] || '').trim(),
              gross: cleanNum(row['Gross'] || row['gross']),
              monthly_ctc: cleanNum(row['Monthly CTC'] || row['monthly_ctc']),
              gross_salary: cleanNum(
                row['Gross Salary'] || row['gross_salary']
              ),
              basic_salary: cleanNum(
                row['Basic Salary'] || row['basic_salary']
              ),
              hra: cleanNum(row['H.R.A'] || row['hra']),
              conveyance_allowance: cleanNum(
                row['Conveyance Allowance'] || row['conveyance_allowance']
              ),
              uniform_allowance: cleanNum(
                row['Uniform Allowance'] || row['uniform_allowance']
              ),
              medical_allowance: cleanNum(
                row['Medical Allowance'] || row['medical_allowance']
              ),
              oth_allowance: cleanNum(
                row['Oth. Allowance'] || row['oth_allowance']
              ),
              salary_payable: cleanNum(
                row['Salary payable'] || row['salary_payable']
              ),
              monthly_employee_pf: cleanNum(
                row['Monthly EmployeePF Contribution'] ||
                  row['monthly_employee_pf']
              ),
              vec_pf_govt: cleanNum(
                row['VEC PF Contribution + 1.00% Govt Charge (monthly)'] ||
                  row['vec_pf_govt']
              ),
              monthly_esic_employee: cleanNum(
                row['Monthly ESIC Employee'] || row['monthly_esic_employee']
              ),
              monthly_vec_esic: cleanNum(
                row['Monthly VEC ESIC'] || row['monthly_vec_esic']
              ),
              professional_tax: cleanNum(
                row['Professional Tax'] || row['professional_tax']
              ),
              tds: cleanNum(row['TDS'] || row['tds']),
              sal_adv: cleanNum(row['Sal. Adv.'] || row['sal_adv']),
              oth_dedn_bonus: cleanNum(
                row['Oth. Dedn and Bonus (-VE)'] || row['oth_dedn_bonus']
              ),
              tot_dedn: cleanNum(row['Tot. Dedn.'] || row['tot_dedn']),
              add_less_prev_diff: cleanNum(
                row['ADD/LESS PREVIOUS DIFF'] || row['add_less_prev_diff']
              ),
              net_salary: cleanNum(row['Net Salary'] || row['net_salary']),
              remark: String(row['Remark'] || row['remark'] || '').trim(),
              employee_id: excelEmpId,
              month: month,
              year: year,
            };
          })
          .filter((row) => row !== null);

        if (mappedData.length === 0) {
          toast.error("No rows found. Ensure the 'Employee' column has data.");
          setFileData([]);
          setSelectedIds([]);
        } else {
          const { uniqueRows, skippedMissingId, duplicateCount } =
            deduplicateSalaryRows(mappedData);

          if (uniqueRows.length === 0) {
            toast.error("No valid rows with 'employee_id' found.");
            setFileData([]);
            setSelectedIds([]);
            return;
          }

          setFileData(uniqueRows);
          setSelectedIds([]);
          setRowSearch('');

          const notes = [];
          if (duplicateCount > 0) notes.push(`${duplicateCount} duplicate merged`);
          if (skippedMissingId > 0)
            notes.push(`${skippedMissingId} missing ID skipped`);

          toast.success(
            notes.length > 0
              ? `Loaded ${uniqueRows.length} rows (${notes.join(', ')})`
              : `Loaded ${uniqueRows.length} rows successfully!`
          );
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to read the file.');
      }
    };

    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  const handleImport = async () => {
    if (fileData.length === 0) return;
    setLoading(true);

    try {
      const cleanedRows = fileData.map(({ _tempId, _isNew, ...rest }) => rest);
      const { uniqueRows, skippedMissingId } =
        deduplicateSalaryRows(cleanedRows);

      if (uniqueRows.length === 0) {
        toast.error('No valid rows with an Employee ID found to upload.');
        setLoading(false);
        return;
      }

      const { error } = await supabase
        .from('salary_slips')
        .upsert(uniqueRows, {
          onConflict: 'employee_id,month,year',
        });

      if (error) throw error;

      toast.success(
        skippedMissingId > 0
          ? `Saved ${uniqueRows.length} slips (${skippedMissingId} row(s) without Employee ID skipped)`
          : `Saved ${uniqueRows.length} salary slips to database!`
      );
      setFileData([]);
      setSelectedIds([]);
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
  // MODE 2: EDIT EXISTING DB LOGIC (WITH SHOW ALL)
  // ==========================================
  const handleSearchExisting = async (forceShowAll = showAllExisting) => {
    setFetching(true);
    setHasSearched(true);
    setDeletedIds([]);
    setSelectedIds([]);
    setRowSearch('');

    try {
      let query = supabase.from('salary_slips').select('*');

      if (!forceShowAll) {
        query = query
          .eq('month', searchMonth)
          .eq('year', searchYear)
          .order('employee', { ascending: true });
      } else {
        query = query
          .order('year', { ascending: false })
          .order('month', { ascending: false })
          .order('employee', { ascending: true });
      }

      const { data, error } = await query;

      if (error) throw error;

      if (!data || data.length === 0) {
        toast.error(
          forceShowAll
            ? 'No salary slip records found in database'
            : `No records found for ${getMonthName(searchMonth)} ${searchYear}`
        );
        setExistingData([]);
      } else {
        const formatted = data.map((row) => ({
          ...row,
          _tempId: row.id,
          _isNew: false,
        }));
        setExistingData(formatted);
        toast.success(`Found ${data.length} record${data.length === 1 ? '' : 's'}!`);
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch records');
    } finally {
      setFetching(false);
    }
  };

  const handleToggleShowAll = () => {
    const next = !showAllExisting;
    setShowAllExisting(next);
    handleSearchExisting(next);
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

      toast.success(
        `Successfully updated ${existingData.length} records and deleted ${deletedIds.length} records!`
      );

      setExistingData([]);
      setDeletedIds([]);
      setSelectedIds([]);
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
  // SHARED EDIT / DELETE / SELECTION LOGIC & BATCH METRICS
  // ==========================================
  const getActiveList = () => (mode === 'import' ? fileData : existingData);
  const activeList = getActiveList();

  const filteredIndexedRows = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    return activeList
      .map((row, originalIdx) => ({ row, originalIdx }))
      .filter(({ row }) => {
        if (!q) return true;
        return (
          String(row.employee || '')
            .toLowerCase()
            .includes(q) ||
          String(row.employee_id || '')
            .toLowerCase()
            .includes(q) ||
          `${row.month}/${row.year}`.includes(q)
        );
      });
  }, [activeList, rowSearch]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const allVisibleSelected = useMemo(() => {
    if (filteredIndexedRows.length === 0) return false;
    return filteredIndexedRows.every(({ row }) => selectedSet.has(row._tempId));
  }, [filteredIndexedRows, selectedSet]);

  const toggleRowSelection = (tempId) => {
    setSelectedIds((prev) =>
      prev.includes(tempId)
        ? prev.filter((id) => id !== tempId)
        : [...prev, tempId]
    );
  };

  const handleToggleSelectAll = () => {
    const visibleIds = filteredIndexedRows.map(({ row }) => row._tempId);
    if (visibleIds.length === 0) return;

    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    const confirmed = window.confirm(
      `Are you sure you want to delete ${count} selected row${count === 1 ? '' : 's'}?`
    );
    if (!confirmed) return;

    const toRemoveSet = new Set(selectedIds);

    if (mode === 'import') {
      setFileData((prev) => prev.filter((r) => !toRemoveSet.has(r._tempId)));
    } else {
      const dbIdsToRemove = existingData
        .filter((r) => toRemoveSet.has(r._tempId) && !r._isNew)
        .map((r) => r.id);

      if (dbIdsToRemove.length > 0) {
        setDeletedIds((prev) => Array.from(new Set([...prev, ...dbIdsToRemove])));
      }
      setExistingData((prev) => prev.filter((r) => !toRemoveSet.has(r._tempId)));
    }

    setSelectedIds([]);
    toast.success(`Removed ${count} selected row${count === 1 ? '' : 's'}`);
  };

  const batchSummary = useMemo(() => {
    if (activeList.length === 0) return null;
    let totalGross = 0;
    let totalNet = 0;
    activeList.forEach((r) => {
      totalGross += Number(r.gross_salary) || 0;
      totalNet += Number(r.net_salary) || 0;
    });
    return {
      count: activeList.length,
      totalGross,
      totalNet,
    };
  }, [activeList]);

  const openEditModal = (originalIndex) => {
    setEditingIndex(originalIndex);
    setEditForm({ ...getActiveList()[originalIndex] });
  };

  const closeEditModal = () => {
    setEditingIndex(null);
    setEditForm({});
  };

  const handleEditChange = (field, value) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const saveEdit = () => {
    const list = [...getActiveList()];
    const originalRow = list[editingIndex];
    const updatedRow = {
      ...editForm,
      employee_id: String(editForm.employee_id || '')
        .trim()
        .toUpperCase(),
      month: Number(editForm.month),
      year: Number(editForm.year),
      _tempId: originalRow._tempId,
      _isNew: originalRow._isNew,
    };

    list[editingIndex] = updatedRow;

    if (mode === 'import') {
      const { uniqueRows } = deduplicateSalaryRows(list);
      setFileData(uniqueRows);
    } else {
      setExistingData(list);
    }

    closeEditModal();
    toast.success('Row updated locally');
  };

  const handleDelete = (originalIndex) => {
    const confirm = window.confirm('Are you sure you want to delete this row?');
    if (!confirm) return;

    const list = getActiveList();
    const rowToDelete = list[originalIndex];

    if (mode === 'import') {
      setFileData(fileData.filter((_, i) => i !== originalIndex));
    } else {
      if (!rowToDelete._isNew) {
        setDeletedIds((prev) => [...prev, rowToDelete.id]);
      }
      setExistingData(existingData.filter((_, i) => i !== originalIndex));
    }
    setSelectedIds((prev) => prev.filter((id) => id !== rowToDelete._tempId));
    toast.success('Row removed');
  };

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

  // Shared Selection Toolbar (Select All + Delete Selected)
  const renderSelectionBar = () => {
    if (filteredIndexedRows.length === 0) return null;
    const selectedCount = selectedIds.length;

    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '8px 12px',
          marginBottom: '10px',
          background: cardBg,
          borderRadius: '13px',
          border: `1px solid ${selectedCount > 0 ? '#16A34A55' : border}`,
          boxShadow: cardShadow,
        }}
      >
        <button
          type="button"
          onClick={handleToggleSelectAll}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: 'transparent',
            border: 'none',
            padding: '2px 0',
            cursor: 'pointer',
            color: textPrimary,
            fontSize: '12px',
            fontWeight: 800,
            fontFamily: THEME.font,
          }}
        >
          <input
            type="checkbox"
            checked={allVisibleSelected}
            onChange={() => {}}
            aria-label="Select all rows"
            style={{
              width: '16px',
              height: '16px',
              accentColor: '#16A34A',
              cursor: 'pointer',
              margin: 0,
            }}
          />
          <span>
            {allVisibleSelected ? 'Deselect All' : 'Select All'} (
            {filteredIndexedRows.length})
          </span>
        </button>

        {selectedCount > 0 && (
          <button
            type="button"
            onClick={handleDeleteSelected}
            style={{
              padding: '6px 12px',
              borderRadius: '9px',
              border: 'none',
              background: 'linear-gradient(135deg, #EF4444, #DC2626)',
              color: '#FFFFFF',
              fontSize: '11px',
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: THEME.font,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              boxShadow: '0 3px 10px rgba(239, 68, 68, 0.3)',
            }}
          >
            🗑️ Delete ({selectedCount})
          </button>
        )}
      </div>
    );
  };

  // Shared Row Card Renderer with Start Checkbox
  const renderSalaryRowCard = (row, originalIdx) => {
    const isChecked = selectedSet.has(row._tempId);

    return (
      <div
        key={row._tempId}
        style={{
          background: cardBg,
          border: `1.5px solid ${isChecked ? '#16A34A' : border}`,
          borderRadius: THEME.radiusLg,
          padding: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          boxShadow: cardShadow,
          transition: 'border-color 0.15s ease',
        }}
      >
        {/* Checkbox at start of entry */}
        <input
          type="checkbox"
          checked={isChecked}
          onChange={() => toggleRowSelection(row._tempId)}
          aria-label={`Select ${row.employee || row.employee_id}`}
          style={{
            width: '18px',
            height: '18px',
            accentColor: '#16A34A',
            cursor: 'pointer',
            flexShrink: 0,
            margin: 0,
          }}
        />

        <div
          onClick={() => toggleRowSelection(row._tempId)}
          style={{
            minWidth: 0,
            flex: 1,
            paddingRight: '6px',
            cursor: 'pointer',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '5px',
            }}
          >
            <span
              style={{
                fontSize: '14px',
                fontWeight: 900,
                color: textPrimary,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {row.employee}
            </span>
            <span
              style={{
                fontSize: '10px',
                background: 'rgba(14, 165, 233, 0.14)',
                color: '#0EA5E9',
                padding: '2px 8px',
                borderRadius: '6px',
                fontWeight: 800,
                letterSpacing: '0.4px',
                flexShrink: 0,
              }}
            >
              {row.employee_id}
            </span>
          </div>
          <div
            style={{
              fontSize: '12px',
              color: textSecondary,
              display: 'flex',
              gap: '12px',
              fontWeight: 500,
            }}
          >
            <span>
              Net:{' '}
              <strong style={{ color: '#16A34A' }}>
                ₹{Number(row.net_salary || 0).toLocaleString('en-IN')}
              </strong>
            </span>
            <span>
              Period:{' '}
              <strong style={{ color: textPrimary }}>
                {row.month}/{row.year}
              </strong>
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => openEditModal(originalIdx)}
            aria-label="Edit row"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: 'none',
              background: 'rgba(14, 165, 233, 0.12)',
              color: '#0EA5E9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => handleDelete(originalIdx)}
            aria-label="Delete row"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              border: 'none',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#EF4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        </div>
      </div>
    );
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
                  EXCEL IMPORT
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
                  SALARY SLIP BULK SYNC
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

          {/* Bottom Subtitle & Sample Template Button */}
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
              📊 Upload or update monthly salary sheets
            </span>
            <button
              type="button"
              onClick={handleDownloadSampleTemplate}
              title="Download sample .xlsx template"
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
              📥 Template
            </button>
          </div>
        </div>
      </div>

      {/* MODE TOGGLE */}
      <div
        style={{
          display: 'flex',
          background: pillTrackBg,
          margin: '0 16px 14px',
          borderRadius: THEME.radiusPill,
          padding: '4px',
          border: `1px solid ${border}`,
        }}
      >
        <button
          type="button"
          onClick={() => {
            setMode('import');
            setHasSearched(false);
            setSelectedIds([]);
            setRowSearch('');
          }}
          style={{
            flex: 1,
            padding: '10px',
            borderRadius: THEME.radiusPill,
            border: 'none',
            background: mode === 'import' ? pillActiveBg : 'transparent',
            color: mode === 'import' ? '#16A34A' : textSecondary,
            fontWeight: mode === 'import' ? 800 : 600,
            fontSize: '12.5px',
            cursor: 'pointer',
            boxShadow: mode === 'import' ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
            transition: 'all 0.2s',
            fontFamily: THEME.font,
          }}
        >
          📤 Upload New Excel
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('edit');
            setFileData([]);
            setSelectedIds([]);
            setRowSearch('');
          }}
          style={{
            flex: 1,
            padding: '10px',
            borderRadius: THEME.radiusPill,
            border: 'none',
            background: mode === 'edit' ? pillActiveBg : 'transparent',
            color: mode === 'edit' ? '#16A34A' : textSecondary,
            fontWeight: mode === 'edit' ? 800 : 600,
            fontSize: '12.5px',
            cursor: 'pointer',
            boxShadow: mode === 'edit' ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
            transition: 'all 0.2s',
            fontFamily: THEME.font,
          }}
        >
          ✏️ Edit Previous Data
        </button>
      </div>

      {/* ==========================================
          MODE 1: IMPORT UI
         ========================================== */}
      {mode === 'import' && (
        <>
          <div style={{ padding: '0 16px 14px' }}>
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `2px dashed ${
                  fileData.length > 0
                    ? '#16A34A'
                    : dark
                    ? 'rgba(148, 163, 184, 0.25)'
                    : '#CBD5E1'
                }`,
                borderRadius: THEME.radiusXl,
                padding: '28px 20px',
                textAlign: 'center',
                background:
                  fileData.length > 0
                    ? dark
                      ? 'rgba(22, 163, 74, 0.1)'
                      : '#F0FDF4'
                    : cardBg,
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 0.25s ease',
                boxShadow: cardShadow,
              }}
            >
              <input
                type="file"
                accept=".csv, .xlsx, .xls"
                ref={fileInputRef}
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />

              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '50%',
                  background:
                    fileData.length > 0
                      ? 'linear-gradient(135deg, #16A34A, #15803D)'
                      : surfaceBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                  border: fileData.length > 0 ? 'none' : `1px solid ${border}`,
                  transition: 'all 0.25s ease',
                }}
              >
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={fileData.length > 0 ? '#FFFFFF' : textMuted}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>

              <div
                style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: textPrimary,
                  marginBottom: '5px',
                }}
              >
                {fileData.length > 0
                  ? 'Upload Another File'
                  : 'Click to Upload Excel / CSV'}
              </div>
              <div
                style={{
                  fontSize: '12px',
                  color: textSecondary,
                  fontWeight: 500,
                }}
              >
                {fileName ? `Selected: ${fileName}` : 'Supports .xlsx, .xls, and .csv'}
              </div>
            </div>
          </div>

          {fileData.length > 0 && (
            <div style={{ padding: '0 16px' }}>
              {/* Batch Summary Strip */}
              {batchSummary && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '8px',
                    marginBottom: '12px',
                  }}
                >
                  <div
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '14px',
                      padding: '10px',
                      boxShadow: cardShadow,
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: textMuted }}>
                      TOTAL SLIPS
                    </div>
                    <div
                      style={{
                        fontSize: '16px',
                        fontWeight: 900,
                        color: textPrimary,
                        marginTop: '2px',
                      }}
                    >
                      {batchSummary.count}
                    </div>
                  </div>
                  <div
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '14px',
                      padding: '10px',
                      boxShadow: cardShadow,
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: textMuted }}>
                      TOTAL GROSS
                    </div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#0EA5E9',
                        marginTop: '3px',
                      }}
                    >
                      ₹{batchSummary.totalGross.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '14px',
                      padding: '10px',
                      boxShadow: cardShadow,
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: textMuted }}>
                      NET PAYOUT
                    </div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#16A34A',
                        marginTop: '3px',
                      }}
                    >
                      ₹{batchSummary.totalNet.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              )}

              {/* Search & Header Row */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '8px',
                }}
              >
                <h3
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    color: textPrimary,
                    margin: 0,
                    textTransform: 'uppercase',
                    letterSpacing: '0.3px',
                  }}
                >
                  Preview Data ({filteredIndexedRows.length}/{fileData.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setFileData([]);
                    setSelectedIds([]);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: THEME.red,
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  Clear All
                </button>
              </div>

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
                  value={rowSearch}
                  onChange={(e) => setRowSearch(e.target.value)}
                  placeholder="Filter preview by employee name or ID..."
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
                {rowSearch && (
                  <button
                    type="button"
                    onClick={() => setRowSearch('')}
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

              {/* Select All + Delete Selected Bar */}
              {renderSelectionBar()}

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  marginBottom: '18px',
                }}
              >
                {filteredIndexedRows.map(({ row, originalIdx }) =>
                  renderSalaryRowCard(row, originalIdx)
                )}
              </div>

              <button
                type="button"
                onClick={handleImport}
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '15px',
                  borderRadius: '14px',
                  border: 'none',
                  background: loading
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '14.5px',
                  boxShadow: loading
                    ? 'none'
                    : '0 8px 20px rgba(22, 163, 74, 0.32)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  fontFamily: THEME.font,
                }}
              >
                {loading
                  ? '⏳ Saving...'
                  : `⬆ Save ${fileData.length} Slips to Database`}
              </button>
            </div>
          )}
        </>
      )}

      {/* ==========================================
          MODE 2: EDIT EXISTING UI (WITH SHOW ALL)
         ========================================== */}
      {mode === 'edit' && (
        <div style={{ padding: '0 16px' }}>
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '18px',
              border: `1px solid ${border}`,
              marginBottom: '14px',
              boxShadow: cardShadow,
            }}
          >
            {/* Filter Header + Show All Toggle */}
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
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Filter Period
              </span>
              <button
                type="button"
                onClick={handleToggleShowAll}
                disabled={fetching}
                style={{
                  padding: '4px 12px',
                  borderRadius: THEME.radiusPill,
                  border: `1px solid ${showAllExisting ? '#16A34A' : border}`,
                  background: showAllExisting
                    ? 'rgba(22, 163, 74, 0.14)'
                    : 'transparent',
                  color: showAllExisting ? '#16A34A' : textSecondary,
                  fontSize: '10.5px',
                  fontWeight: 800,
                  cursor: fetching ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                {showAllExisting ? '✓ Showing All' : 'Show All'}
              </button>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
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
                    value={searchMonth}
                    disabled={showAllExisting}
                    onChange={(e) => setSearchMonth(parseInt(e.target.value, 10))}
                    style={{
                      ...selectStyle,
                      color: showAllExisting ? textMuted : textPrimary,
                      cursor: showAllExisting ? 'not-allowed' : 'pointer',
                      opacity: showAllExisting ? 0.55 : 1,
                    }}
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        {getMonthName(m)}
                      </option>
                    ))}
                  </select>
                  <span
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: '10px',
                      color: textMuted,
                      pointerEvents: 'none',
                    }}
                  >
                    ▼
                  </span>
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
                    value={searchYear}
                    disabled={showAllExisting}
                    onChange={(e) => setSearchYear(parseInt(e.target.value, 10))}
                    style={{
                      ...selectStyle,
                      color: showAllExisting ? textMuted : textPrimary,
                      cursor: showAllExisting ? 'not-allowed' : 'pointer',
                      opacity: showAllExisting ? 0.55 : 1,
                    }}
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
                  <span
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: '10px',
                      color: textMuted,
                      pointerEvents: 'none',
                    }}
                  >
                    ▼
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSearchExisting(showAllExisting)}
              disabled={fetching}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '13px',
                border: 'none',
                background: fetching
                  ? '#64748B'
                  : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '13.5px',
                cursor: fetching ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                fontFamily: THEME.font,
              }}
            >
              {fetching
                ? 'Searching...'
                : showAllExisting
                ? '🔍 Load All Database Records'
                : '🔍 Search Database'}
            </button>
          </div>

          {hasSearched && (existingData.length > 0 || deletedIds.length > 0) && (
            <div>
              {/* Batch Summary Strip */}
              {batchSummary && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '8px',
                    marginBottom: '12px',
                  }}
                >
                  <div
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '14px',
                      padding: '10px',
                      boxShadow: cardShadow,
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: textMuted }}>
                      RECORDS
                    </div>
                    <div
                      style={{
                        fontSize: '16px',
                        fontWeight: 900,
                        color: textPrimary,
                        marginTop: '2px',
                      }}
                    >
                      {batchSummary.count}
                    </div>
                  </div>
                  <div
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '14px',
                      padding: '10px',
                      boxShadow: cardShadow,
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: textMuted }}>
                      TOTAL GROSS
                    </div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#0EA5E9',
                        marginTop: '3px',
                      }}
                    >
                      ₹{batchSummary.totalGross.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div
                    style={{
                      background: cardBg,
                      border: `1px solid ${border}`,
                      borderRadius: '14px',
                      padding: '10px',
                      boxShadow: cardShadow,
                    }}
                  >
                    <div style={{ fontSize: '9px', fontWeight: 800, color: textMuted }}>
                      NET PAYOUT
                    </div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 900,
                        color: '#16A34A',
                        marginTop: '3px',
                      }}
                    >
                      ₹{batchSummary.totalNet.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '8px',
                }}
              >
                <h3
                  style={{
                    fontSize: '13px',
                    fontWeight: 800,
                    color: textPrimary,
                    margin: 0,
                    textTransform: 'uppercase',
                    letterSpacing: '0.3px',
                  }}
                >
                  Found {filteredIndexedRows.length}/{existingData.length} Records
                </h3>
                {existingData.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCurrentList}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: `1px solid ${border}`,
                      background: cardBg,
                      color: '#16A34A',
                      fontSize: '10.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                    }}
                  >
                    📤 Export Excel
                  </button>
                )}
              </div>

              {existingData.length > 0 && (
                <>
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
                      value={rowSearch}
                      onChange={(e) => setRowSearch(e.target.value)}
                      placeholder="Filter by employee name, ID, or month/year..."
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
                    {rowSearch && (
                      <button
                        type="button"
                        onClick={() => setRowSearch('')}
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

                  {/* Select All + Delete Selected Bar */}
                  {renderSelectionBar()}

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      marginBottom: '18px',
                    }}
                  >
                    {filteredIndexedRows.map(({ row, originalIdx }) =>
                      renderSalaryRowCard(row, originalIdx)
                    )}
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={handleUpdateExisting}
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '15px',
                  borderRadius: '14px',
                  border: 'none',
                  background: loading
                    ? '#64748B'
                    : 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '14.5px',
                  boxShadow: loading
                    ? 'none'
                    : '0 8px 20px rgba(245, 158, 11, 0.3)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  fontFamily: THEME.font,
                }}
              >
                {loading
                  ? '⏳ Saving...'
                  : deletedIds.length > 0
                  ? `💾 Save Changes & Delete ${deletedIds.length} Row(s)`
                  : '💾 Save All Changes to Database'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* EDIT MODAL (Shared for both modes) */}
      {editingIndex !== null && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
            }}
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
                  fontWeight: 900,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                Edit Record
              </h3>
              <button
                type="button"
                onClick={closeEditModal}
                style={{
                  background: surfaceBg,
                  border: `1px solid ${border}`,
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: textSecondary,
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                marginBottom: '22px',
              }}
            >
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
                  <label
                    style={{
                      display: 'block',
                      fontSize: '10.5px',
                      fontWeight: 800,
                      color: textMuted,
                      marginBottom: '5px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                    }}
                  >
                    {field.label}
                  </label>
                  <input
                    type={field.type}
                    value={editForm[field.key] ?? ''}
                    onChange={(e) =>
                      handleEditChange(
                        field.key,
                        field.type === 'number'
                          ? cleanNum(e.target.value)
                          : e.target.value
                      )
                    }
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      border: `1px solid ${border}`,
                      background: surfaceBg,
                      color: textPrimary,
                      fontSize: '14px',
                      boxSizing: 'border-box',
                      outline: 'none',
                      fontWeight: 600,
                      fontFamily: THEME.font,
                    }}
                  />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={closeEditModal}
                style={{
                  flex: 1,
                  padding: '13px',
                  borderRadius: '12px',
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                style={{
                  flex: 1,
                  padding: '13px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default ExcelImport;