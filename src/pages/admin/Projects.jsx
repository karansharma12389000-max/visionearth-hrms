// src/pages/admin/Projects.jsx
//
// Vision Earth HRMS — Executive Admin Project Code Manager
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing DB-first CRUD, stale-fetch protection, live duplicate/similar detection & RLS checks preserved untouched
// ✅ All-Role User Assignment per Project (Employees, Admins & all roles) + "Select All Users" toggle
// ✅ Resilient user fetch (select('*') + users/employees fallback + role badge display)
// ✅ Zero dead code (Escape modal close, toggleDark, CSV Export, Bulk Add, Copy Code)

import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import { buildCSV, downloadCSV, timestamp } from '../../utils/csvExport';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

export const AdminProjects = () => {
  const { theme, toggleDark } = useTheme();
  const dark = isDark(theme);

  // Data
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Stale-fetch protection
  const latestFetchIdRef = useRef(0);

  // Add form & Bulk add modal
  const [newName, setNewName] = useState('');
  const [addAllEmployees, setAddAllEmployees] = useState(true);
  const [addSelectedIds, setAddSelectedIds] = useState([]);
  const [addEmpSearch, setAddEmpSearch] = useState('');
  const [showAddAssignBox, setShowAddAssignBox] = useState(false);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Search & Sort
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(true);

  // Edit modal
  const [editing, setEditing] = useState(null);
  const [editName, setEditName] = useState('');
  const [editAllEmployees, setEditAllEmployees] = useState(true);
  const [editSelectedIds, setEditSelectedIds] = useState([]);
  const [editEmpSearch, setEditEmpSearch] = useState('');

  // Delete modal
  const [deleting, setDeleting] = useState(null);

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
  // FETCH PROJECTS & ALL USERS (ALL ROLES) — stale-safe
  // ============================================
  const fetchProjects = async () => {
    latestFetchIdRef.current += 1;
    const myId = latestFetchIdRef.current;

    const { data, error } = await supabase
      .from('projects')
      .select('name, assigned_employee_ids')
      .order('name', { ascending: true });

    if (myId !== latestFetchIdRef.current) return false;

    if (error) {
      console.error('Failed to load projects:', error);
      toast.error(error.message || 'Failed to load projects');
      return false;
    }

    setProjects(data || []);
    return true;
  };

  const fetchEmployees = async () => {
    let rows = [];

    // 1. Fetch all users across all roles from `users` table
    const usersRes = await supabase
      .from('users')
      .select('*')
      .order('name', { ascending: true });

    if (!usersRes.error && Array.isArray(usersRes.data) && usersRes.data.length > 0) {
      rows = usersRes.data;
    } else {
      // 2. Fallback to `employees` table if `users` is empty or named differently
      const empRes = await supabase
        .from('employees')
        .select('*')
        .order('name', { ascending: true });

      if (!empRes.error && Array.isArray(empRes.data)) {
        rows = empRes.data;
      } else if (usersRes.error) {
        console.error('Failed to load users:', usersRes.error);
        toast.error(usersRes.error.message || 'Failed to load users');
        return;
      }
    }

    // Include ALL roles (Employee, Admin, Manager, etc.)
    const finalList = rows
      .filter((u) => u && u.id != null)
      .map((u) => {
        const rawRole = String(u.role || 'Employee').trim();
        const formattedRole =
          rawRole.charAt(0).toUpperCase() + rawRole.slice(1).toLowerCase();
        return {
          ...u,
          id: u.id,
          name: u.name || u.full_name || u.email || 'Unnamed User',
          employee_id: u.employee_id || u.emp_id || u.employee_code || '',
          department: u.department || u.designation || '',
          roleLabel: formattedRole,
          isAdmin: ['admin', 'superadmin', 'super_admin'].includes(
            rawRole.toLowerCase()
          ),
        };
      });

    setEmployees(finalList);
    setAddSelectedIds(finalList.map((e) => e.id));
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      await Promise.all([fetchProjects(), fetchEmployees()]);
      setLoading(false);
    })();
  }, []);

  // Escape key closes open modals
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (deleting) setDeleting(null);
      else if (editing) {
        setEditing(null);
        setEditName('');
      } else if (showBulkModal) {
        setShowBulkModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleting, editing, showBulkModal, busy]);

  // ============================================
  // HELPERS
  // ============================================
  const sortNames = (arr) =>
    [...arr].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );

  const normalizeAssignedPayload = (isAll, selectedIds) => {
    if (isAll) return null;
    return Array.from(new Set(selectedIds));
  };

  const getAssignmentSummary = (project) => {
    const ids = project?.assigned_employee_ids;
    if (!Array.isArray(ids)) {
      return { isAll: true, label: 'All Users' };
    }
    if (ids.length === 0) {
      return { isAll: false, label: '0 Users' };
    }
    return {
      isAll: false,
      label: `${ids.length} User${ids.length === 1 ? '' : 's'}`,
    };
  };

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    toast.success(`Copied "${code}"`);
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      toast.error('No project codes to export');
      return;
    }
    const empMap = new Map(employees.map((e) => [e.id, e.name]));
    const rows = filtered.map((p, idx) => {
      const assignedLabel = !Array.isArray(p.assigned_employee_ids)
        ? 'All Users'
        : p.assigned_employee_ids.length === 0
        ? 'None'
        : p.assigned_employee_ids
            .map((id) => empMap.get(id) || id)
            .join(', ');
      return {
        sr_no: idx + 1,
        project_code: p.name,
        assigned_users: assignedLabel,
      };
    });
    const columns = [
      { key: 'sr_no', label: 'SR No.' },
      { key: 'project_code', label: 'Project Code' },
      { key: 'assigned_users', label: 'Assigned Users' },
    ];
    const csv = buildCSV(rows, columns);
    downloadCSV(`VEC_Project_Codes_${timestamp()}.csv`, csv);
    toast.success(`Exported ${rows.length} project code(s)`);
  };

  // ============================================
  // LIVE DUPLICATE CHECK
  // ============================================
  const trimmedNew = newName.trim();
  const lowerNew = trimmedNew.toLowerCase();

  const exactMatch = useMemo(() => {
    if (!lowerNew) return null;
    return projects.find((p) => p.name.toLowerCase() === lowerNew) || null;
  }, [projects, lowerNew]);

  const similarCodes = useMemo(() => {
    if (lowerNew.length < 2) return [];
    return projects.filter((p) => p.name.toLowerCase().includes(lowerNew));
  }, [projects, lowerNew]);

  // ============================================
  // ADD SINGLE PROJECT
  // ============================================
  const handleAdd = async () => {
    const name = trimmedNew;
    if (!name) {
      toast.error('Enter a project code');
      return;
    }
    if (exactMatch) {
      toast.error(`"${exactMatch.name}" already exists`);
      return;
    }
    if (!addAllEmployees && addSelectedIds.length === 0) {
      toast.error('Select at least one user or choose "Select All Users"');
      return;
    }
    if (busy) return;

    const assignedPayload = normalizeAssignedPayload(
      addAllEmployees,
      addSelectedIds
    );

    setBusy(true);
    try {
      const { data: inserted, error } = await supabase
        .from('projects')
        .insert({ name, assigned_employee_ids: assignedPayload })
        .select('name, assigned_employee_ids');

      if (error) {
        if (error.code === '23505') {
          toast.error(`"${name}" already exists in the database`);
        } else {
          toast.error(error.message || 'Failed to add project');
        }
        await fetchProjects();
        return;
      }

      if (!inserted || inserted.length === 0) {
        toast.error('Add was blocked by the database. Check the INSERT policy.');
        await fetchProjects();
        return;
      }

      setProjects((prev) =>
        sortNames([...prev, { name, assigned_employee_ids: assignedPayload }])
      );
      setNewName('');
      setSearch('');
      setAddAllEmployees(true);
      setAddSelectedIds(employees.map((e) => e.id));
      setAddEmpSearch('');
      setShowAddAssignBox(false);
      toast.success(`Added: ${name}`);

      fetchProjects();
    } finally {
      setBusy(false);
    }
  };

  // ============================================
  // BULK ADD MULTIPLE PROJECTS (ONE PER LINE)
  // ============================================
  const handleBulkAdd = async () => {
    const existingSet = new Set(projects.map((p) => p.name.toLowerCase()));
    const seenInBatch = new Set();
    const toInsert = [];

    bulkText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((code) => {
        const lower = code.toLowerCase();
        if (!existingSet.has(lower) && !seenInBatch.has(lower)) {
          seenInBatch.add(lower);
          toInsert.push({ name: code, assigned_employee_ids: null });
        }
      });

    if (toInsert.length === 0) {
      toast.error('No new unique project codes found to add');
      return;
    }

    if (busy) return;
    setBusy(true);
    try {
      const { data: inserted, error } = await supabase
        .from('projects')
        .insert(toInsert)
        .select('name, assigned_employee_ids');

      if (error) {
        toast.error(error.message || 'Bulk add failed');
        await fetchProjects();
        return;
      }

      if (!inserted || inserted.length === 0) {
        toast.error('Add was blocked by the database. Check the INSERT policy.');
        await fetchProjects();
        return;
      }

      setProjects((prev) => sortNames([...prev, ...inserted]));
      setBulkText('');
      setShowBulkModal(false);
      toast.success(`Added ${inserted.length} new project code(s)!`);

      fetchProjects();
    } finally {
      setBusy(false);
    }
  };

  // ============================================
  // EDIT & USER ASSIGNMENT MODAL
  // ============================================
  const openEdit = (project) => {
    setEditing({ original: project.name });
    setEditName(project.name);
    setEditEmpSearch('');

    if (!Array.isArray(project.assigned_employee_ids)) {
      setEditAllEmployees(true);
      setEditSelectedIds(employees.map((e) => e.id));
    } else {
      setEditAllEmployees(false);
      setEditSelectedIds(project.assigned_employee_ids);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const next = editName.trim();
    const original = editing.original;

    if (!next) {
      toast.error('Name cannot be empty');
      return;
    }
    if (!editAllEmployees && editSelectedIds.length === 0) {
      toast.error('Select at least one user or choose "Select All Users"');
      return;
    }

    const dupe = projects.find(
      (p) => p.name !== original && p.name.toLowerCase() === next.toLowerCase()
    );
    if (dupe) {
      toast.error('Another project already has this code');
      return;
    }

    const assignedPayload = normalizeAssignedPayload(
      editAllEmployees,
      editSelectedIds
    );

    if (busy) return;
    setBusy(true);
    try {
      const { data: updated, error } = await supabase
        .from('projects')
        .update({ name: next, assigned_employee_ids: assignedPayload })
        .eq('name', original)
        .select('name, assigned_employee_ids');

      if (error) {
        if (error.code === '23505') {
          toast.error('Duplicate project code');
        } else {
          toast.error(error.message || 'Failed to update');
        }
        await fetchProjects();
        return;
      }

      if (!updated || updated.length === 0) {
        toast.error('Update was blocked by the database. Check the UPDATE policy.');
        await fetchProjects();
        return;
      }

      setProjects((prev) =>
        sortNames(
          prev.map((p) =>
            p.name === original
              ? { name: next, assigned_employee_ids: assignedPayload }
              : p
          )
        )
      );
      setEditing(null);
      setEditName('');
      toast.success('Updated');

      fetchProjects();
    } finally {
      setBusy(false);
    }
  };

  // ============================================
  // DELETE — verifies the row was actually removed
  // ============================================
  const handleDelete = async () => {
    if (!deleting) return;
    const name = deleting.name;

    if (busy) return;
    setBusy(true);
    try {
      const { data: deleted, error } = await supabase
        .from('projects')
        .delete()
        .eq('name', name)
        .select();

      if (error) {
        console.error('Delete error:', error);
        toast.error(error.message || 'Failed to delete');
        await fetchProjects();
        return;
      }

      if (!deleted || deleted.length === 0) {
        console.error('Delete affected 0 rows for:', name);
        toast.error(
          `Could not delete "${name}". A database policy may be blocking it.`
        );
        setDeleting(null);
        await fetchProjects();
        return;
      }

      setProjects((prev) => prev.filter((p) => p.name !== name));
      setDeleting(null);
      toast.success(`Deleted: ${name}`);

      fetchProjects();
    } catch (err) {
      console.error('Delete failed:', err);
      toast.error(err.message || 'Failed to delete');
      await fetchProjects();
    } finally {
      setBusy(false);
    }
  };

  // ============================================
  // FILTER & SORT
  // ============================================
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = q
      ? projects.filter((p) => p.name.toLowerCase().includes(q))
      : projects;

    return [...base].sort((a, b) => {
      const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      return sortAsc ? cmp : -cmp;
    });
  }, [projects, search, sortAsc]);

  // ============================================
  // REUSABLE ALL-ROLE USER SELECTOR PANEL (Add & Edit)
  // ============================================
  const renderEmployeeSelector = ({
    isAll,
    setIsAll,
    selectedIds,
    setSelectedIds,
    empSearch,
    setEmpSearch,
  }) => {
    const q = empSearch.trim().toLowerCase();
    const visibleEmployees = q
      ? employees.filter(
          (e) =>
            (e.name || '').toLowerCase().includes(q) ||
            String(e.employee_id || '').toLowerCase().includes(q) ||
            (e.department || '').toLowerCase().includes(q) ||
            (e.roleLabel || '').toLowerCase().includes(q)
        )
      : employees;

    const allChecked =
      isAll || (employees.length > 0 && selectedIds.length === employees.length);

    const handleToggleSelectAll = () => {
      if (allChecked) {
        setIsAll(false);
        setSelectedIds([]);
      } else {
        setIsAll(true);
        setSelectedIds(employees.map((e) => e.id));
      }
    };

    const handleToggleOne = (empId) => {
      const baseIds = isAll ? employees.map((e) => e.id) : selectedIds;
      const exists = baseIds.includes(empId);
      const next = exists
        ? baseIds.filter((id) => id !== empId)
        : [...baseIds, empId];

      if (employees.length > 0 && next.length === employees.length) {
        setIsAll(true);
        setSelectedIds(next);
      } else {
        setIsAll(false);
        setSelectedIds(next);
      }
    };

    return (
      <div
        style={{
          marginTop: '10px',
          padding: '12px',
          borderRadius: THEME.radiusMd,
          background: surfaceBg,
          border: `1px solid ${border}`,
        }}
      >
        {/* Select All Users Master Toggle */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 10px',
            borderRadius: '10px',
            background: allChecked
              ? 'rgba(22, 163, 74, 0.14)'
              : dark
              ? '#1E293B'
              : '#FFFFFF',
            border: `1.5px solid ${allChecked ? '#16A34A' : border}`,
            cursor: 'pointer',
            marginBottom: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              checked={allChecked}
              onChange={handleToggleSelectAll}
              style={{
                width: '16px',
                height: '16px',
                accentColor: '#16A34A',
                cursor: 'pointer',
              }}
            />
            <span
              style={{
                fontSize: '12px',
                fontWeight: 800,
                color: allChecked ? '#16A34A' : textPrimary,
              }}
            >
              Select All Users (All Roles)
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              fontWeight: 800,
              color: textMuted,
            }}
          >
            {allChecked
              ? `All (${employees.length})`
              : `${selectedIds.length} / ${employees.length}`}
          </span>
        </label>

        {/* Search User Filter */}
        <input
          type="text"
          value={empSearch}
          onChange={(e) => setEmpSearch(e.target.value)}
          placeholder="🔍 Filter by name, ID, role or department..."
          style={{
            width: '100%',
            padding: '8px 10px',
            borderRadius: '9px',
            border: `1px solid ${border}`,
            background: cardBg,
            color: textPrimary,
            fontSize: '11.5px',
            fontWeight: 600,
            outline: 'none',
            fontFamily: THEME.font,
            boxSizing: 'border-box',
            marginBottom: '8px',
          }}
        />

        {/* Scrollable User Checkboxes */}
        <div
          style={{
            maxHeight: '175px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          {visibleEmployees.length === 0 ? (
            <div
              style={{
                fontSize: '11px',
                color: textMuted,
                textAlign: 'center',
                padding: '12px 0',
                fontStyle: 'italic',
              }}
            >
              No users found
            </div>
          ) : (
            visibleEmployees.map((emp) => {
              const checked = isAll || selectedIds.includes(emp.id);
              return (
                <label
                  key={emp.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '9px',
                    padding: '7px 9px',
                    borderRadius: '9px',
                    background: checked
                      ? dark
                        ? 'rgba(22, 163, 74, 0.1)'
                        : '#F0FDF4'
                      : cardBg,
                    border: `1px solid ${
                      checked ? 'rgba(22, 163, 74, 0.35)' : border
                    }`,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleOne(emp.id)}
                    style={{
                      width: '15px',
                      height: '15px',
                      accentColor: '#16A34A',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: textPrimary,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {emp.name}
                      </span>
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: emp.isAdmin
                            ? 'rgba(139, 92, 246, 0.14)'
                            : 'rgba(22, 163, 74, 0.12)',
                          color: emp.isAdmin ? '#8B5CF6' : '#16A34A',
                          border: `1px solid ${
                            emp.isAdmin
                              ? 'rgba(139, 92, 246, 0.35)'
                              : 'rgba(22, 163, 74, 0.3)'
                          }`,
                          flexShrink: 0,
                        }}
                      >
                        {emp.roleLabel}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: '10px',
                        color: textMuted,
                        fontWeight: 600,
                        marginTop: '1px',
                      }}
                    >
                      {emp.employee_id || emp.roleLabel}
                      {emp.department ? ` · ${emp.department}` : ''}
                    </div>
                  </div>
                </label>
              );
            })
          )}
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
                  PROJECT CODES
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
                  MASTER DIRECTORY
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                title="Bulk add multiple project codes"
                style={{
                  padding: '8px 12px',
                  borderRadius: '12px',
                  border: `1px solid ${
                    dark ? 'rgba(74, 222, 128, 0.28)' : '#BBF7D0'
                  }`,
                  background: dark ? 'rgba(34, 197, 94, 0.14)' : '#F0FDF4',
                  color: dark ? '#4ADE80' : '#15803D',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  whiteSpace: 'nowrap',
                }}
              >
                + Bulk Add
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
              📁 {projects.length} active project{projects.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              title="Export project codes to CSV"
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

      {/* ADD FORM */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            background: cardBg,
            borderRadius: THEME.radiusLg,
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
            padding: '16px',
          }}
        >
          <label
            style={{
              display: 'block',
              fontSize: '10px',
              fontWeight: 700,
              color: textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              marginBottom: '6px',
            }}
          >
            Add Project Code
          </label>

          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
              }}
              placeholder="Type a code, e.g. Reliance"
              style={{
                flex: 1,
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${
                  exactMatch
                    ? THEME.red
                    : similarCodes.length > 0
                    ? THEME.amber
                    : border
                }`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                boxSizing: 'border-box',
                transition: 'border-color 0.2s ease',
              }}
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={busy || !!exactMatch}
              style={{
                padding: '12px 20px',
                borderRadius: THEME.radiusMd,
                border: 'none',
                background:
                  busy || exactMatch
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '13px',
                cursor: busy || exactMatch ? 'not-allowed' : 'pointer',
                boxShadow:
                  busy || exactMatch
                    ? 'none'
                    : '0 4px 12px rgba(22, 163, 74, 0.28)',
                fontFamily: THEME.font,
                letterSpacing: '0.3px',
                whiteSpace: 'nowrap',
              }}
            >
              {busy ? '…' : '+ Add'}
            </button>
          </div>

          {/* Assign Users Toggle Bar on Add Form */}
          <div
            style={{
              marginTop: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <button
              type="button"
              onClick={() => setShowAddAssignBox((v) => !v)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: '#16A34A',
                fontSize: '11.5px',
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: THEME.font,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              👥 Assign Users:{' '}
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(22, 163, 74, 0.14)',
                  color: '#16A34A',
                  fontSize: '10.5px',
                }}
              >
                {addAllEmployees
                  ? `All (${employees.length})`
                  : `${addSelectedIds.length} Selected`}
              </span>{' '}
              <span>{showAddAssignBox ? '▲' : '▼'}</span>
            </button>
          </div>

          {showAddAssignBox &&
            renderEmployeeSelector({
              isAll: addAllEmployees,
              setIsAll: setAddAllEmployees,
              selectedIds: addSelectedIds,
              setSelectedIds: setAddSelectedIds,
              empSearch: addEmpSearch,
              setEmpSearch: setAddEmpSearch,
            })}

          {trimmedNew.length >= 2 && (
            <>
              {exactMatch && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '10px 12px',
                    borderRadius: THEME.radiusMd,
                    background: dark ? 'rgba(239,68,68,0.12)' : THEME.redSoft,
                    border: `1px solid ${THEME.red}40`,
                    color: THEME.red,
                    fontSize: '11px',
                    fontWeight: 700,
                    lineHeight: 1.4,
                  }}
                >
                  ⛔ <strong>Exact duplicate!</strong> "{exactMatch.name}" already
                  exists. Cannot add.
                </div>
              )}

              {!exactMatch && similarCodes.length > 0 && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '10px 12px',
                    borderRadius: THEME.radiusMd,
                    background: dark
                      ? 'rgba(245,158,11,0.12)'
                      : THEME.orangeSoft,
                    border: `1px solid ${THEME.amber}40`,
                  }}
                >
                  <div
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      color: dark ? '#FDE68A' : '#B45309',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      marginBottom: '6px',
                    }}
                  >
                    ⚠️ {similarCodes.length} similar code
                    {similarCodes.length === 1 ? '' : 's'} already in DB
                  </div>
                  <div
                    style={{
                      maxHeight: '120px',
                      overflowY: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                    }}
                  >
                    {similarCodes.slice(0, 6).map((p) => (
                      <div
                        key={p.name}
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          color: dark ? '#FDE68A' : '#78350F',
                          padding: '4px 0',
                          borderBottom: `1px dashed ${THEME.amber}30`,
                          wordBreak: 'break-word',
                        }}
                      >
                        📁 {p.name}
                      </div>
                    ))}
                    {similarCodes.length > 6 && (
                      <div
                        style={{
                          fontSize: '10px',
                          color: dark ? '#FDE68A' : '#78350F',
                          fontWeight: 700,
                          marginTop: '2px',
                        }}
                      >
                        + {similarCodes.length - 6} more...
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!exactMatch && similarCodes.length === 0 && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '10px 12px',
                    borderRadius: THEME.radiusMd,
                    background: dark
                      ? 'rgba(22, 163, 74, 0.12)'
                      : '#F0FDF4',
                    border: '1px solid rgba(22, 163, 74, 0.3)',
                    color: '#16A34A',
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  ✅ No similar code found in the database
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* SEARCH + SORT */}
      <div style={{ padding: '0 16px 12px', display: 'flex', gap: '8px' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔍 Search all codes..."
            style={{
              width: '100%',
              padding: '12px 34px 12px 14px',
              borderRadius: THEME.radiusMd,
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '13px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
              boxSizing: 'border-box',
              boxShadow: cardShadow,
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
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

        <button
          type="button"
          onClick={() => setSortAsc((v) => !v)}
          title={
            sortAsc
              ? 'Sorted A → Z (Click for Z → A)'
              : 'Sorted Z → A (Click for A → Z)'
          }
          style={{
            padding: '0 13px',
            borderRadius: THEME.radiusMd,
            border: `1px solid ${border}`,
            background: cardBg,
            color: textPrimary,
            fontSize: '11.5px',
            fontWeight: 800,
            cursor: 'pointer',
            fontFamily: THEME.font,
            boxShadow: cardShadow,
            whiteSpace: 'nowrap',
          }}
        >
          {sortAsc ? 'A–Z ↓' : 'Z–A ↑'}
        </button>
      </div>

      {/* COUNT */}
      <div
        style={{
          padding: '0 16px 8px',
          fontSize: '11px',
          color: textMuted,
          fontWeight: 600,
        }}
      >
        {filtered.length} of {projects.length} shown
      </div>

      {/* LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        {loading ? (
          <div
            style={{
              textAlign: 'center',
              padding: '40px 0',
              color: textSecondary,
            }}
          >
            Loading...
          </div>
        ) : filtered.length === 0 ? (
          <div
            style={{
              padding: '40px 24px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
              boxShadow: cardShadow,
            }}
          >
            <div style={{ fontSize: '40px', marginBottom: '8px' }}>📁</div>
            <p
              style={{
                fontSize: '13px',
                fontWeight: 700,
                color: textSecondary,
                margin: 0,
              }}
            >
              {search ? 'No matches found' : 'No projects yet'}
            </p>
            <p
              style={{
                fontSize: '11px',
                color: textMuted,
                marginTop: '4px',
                margin: 0,
              }}
            >
              {search ? 'Try a different search' : 'Add your first project above'}
            </p>
          </div>
        ) : (
          filtered.map((project) => {
            const assignMeta = getAssignmentSummary(project);
            return (
              <div
                key={project.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 14px',
                  marginBottom: '8px',
                  background: cardBg,
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                }}
              >
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    background: 'rgba(22, 163, 74, 0.14)',
                    color: '#16A34A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  📁
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '12.5px',
                      fontWeight: 700,
                      color: textPrimary,
                      wordBreak: 'break-word',
                      lineHeight: 1.4,
                    }}
                  >
                    {project.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(project)}
                    title="Click to assign users to this project"
                    style={{
                      marginTop: '4px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      border: `1px solid ${
                        assignMeta.isAll
                          ? 'rgba(22, 163, 74, 0.3)'
                          : 'rgba(59, 130, 246, 0.35)'
                      }`,
                      background: assignMeta.isAll
                        ? 'rgba(22, 163, 74, 0.1)'
                        : 'rgba(59, 130, 246, 0.12)',
                      color: assignMeta.isAll ? '#16A34A' : '#3B82F6',
                      fontSize: '10px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                    }}
                  >
                    👥 {assignMeta.label}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyCode(project.name)}
                  title="Copy project code"
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    border: `1px solid ${border}`,
                    background: surfaceBg,
                    color: textSecondary,
                    cursor: 'pointer',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    flexShrink: 0,
                  }}
                >
                  📋
                </button>

                <button
                  type="button"
                  onClick={() => openEdit(project)}
                  title="Edit & Assign Users"
                  disabled={busy}
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    border: '1px solid rgba(22, 163, 74, 0.35)',
                    background: 'rgba(22, 163, 74, 0.12)',
                    color: '#16A34A',
                    cursor: busy ? 'not-allowed' : 'pointer',
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    flexShrink: 0,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  ✏️
                </button>

                <button
                  type="button"
                  onClick={() => setDeleting(project)}
                  title="Delete"
                  disabled={busy}
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    border: `1px solid ${THEME.red}40`,
                    background: THEME.red + '12',
                    color: THEME.red,
                    cursor: busy ? 'not-allowed' : 'pointer',
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    flexShrink: 0,
                    opacity: busy ? 0.5 : 1,
                  }}
                >
                  🗑️
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* BULK ADD MODAL */}
      {showBulkModal && (
        <div
          onClick={() => !busy && setShowBulkModal(false)}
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
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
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
              <h3
                style={{
                  fontSize: '17px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                📥 Bulk Add Project Codes
              </h3>
              <button
                type="button"
                onClick={() => !busy && setShowBulkModal(false)}
                style={{
                  fontSize: '20px',
                  color: textMuted,
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <p
              style={{
                fontSize: '11.5px',
                color: textSecondary,
                marginTop: 0,
                marginBottom: '12px',
                lineHeight: 1.45,
              }}
            >
              Enter one project code per line. Duplicate codes already in the
              database will be skipped automatically.
            </p>

            <textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              rows={6}
              placeholder={'Reliance Solar Site\nTata Power Grid\nAdani Green Phase 2'}
              autoFocus
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                boxSizing: 'border-box',
                marginBottom: '16px',
                resize: 'vertical',
              }}
            />

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => !busy && setShowBulkModal(false)}
                disabled={busy}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: busy ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkAdd}
                disabled={busy || !bulkText.trim()}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background:
                    busy || !bulkText.trim()
                      ? '#64748B'
                      : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: busy || !bulkText.trim() ? 'not-allowed' : 'pointer',
                  boxShadow:
                    busy || !bulkText.trim()
                      ? 'none'
                      : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                }}
              >
                {busy ? 'Adding…' : 'Add All Codes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT & USER ASSIGNMENT MODAL */}
      {editing && (
        <div
          onClick={() => !busy && (setEditing(null), setEditName(''))}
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
            }}
          >
            <h3
              style={{
                fontSize: '17px',
                fontWeight: 800,
                color: textPrimary,
                margin: '0 0 12px',
              }}
            >
              ✏️ Edit Project & Assign Users
            </h3>

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 700,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              Project Code
            </label>

            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEdit();
              }}
              autoFocus
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13px',
                fontWeight: 600,
                outline: 'none',
                fontFamily: THEME.font,
                boxSizing: 'border-box',
                marginBottom: '14px',
              }}
            />

            <label
              style={{
                display: 'block',
                fontSize: '10px',
                fontWeight: 700,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '2px',
              }}
            >
              👥 Allowed Users for Attendance (All Roles)
            </label>

            {renderEmployeeSelector({
              isAll: editAllEmployees,
              setIsAll: setEditAllEmployees,
              selectedIds: editSelectedIds,
              setSelectedIds: setEditSelectedIds,
              empSearch: editEmpSearch,
              setEmpSearch: setEditEmpSearch,
            })}

            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button
                type="button"
                onClick={() => !busy && (setEditing(null), setEditName(''))}
                disabled={busy}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: busy ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={busy}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: busy
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: busy ? 'not-allowed' : 'pointer',
                  boxShadow: busy
                    ? 'none'
                    : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                }}
              >
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {deleting && (
        <div
          onClick={() => !busy && setDeleting(null)}
          style={{
            position: 'fixed',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(6px)',
            zIndex: 2100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '400px',
              width: '100%',
              textAlign: 'center',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
            }}
          >
            <span
              style={{ fontSize: '44px', display: 'block', marginBottom: '10px' }}
            >
              ⚠️
            </span>
            <h3
              style={{
                fontSize: '17px',
                fontWeight: 800,
                color: textPrimary,
                marginBottom: '8px',
              }}
            >
              Delete Project?
            </h3>
            <p
              style={{
                fontSize: '12px',
                color: textSecondary,
                marginBottom: '18px',
                lineHeight: 1.5,
              }}
            >
              Remove{' '}
              <strong style={{ color: textPrimary }}>{deleting.name}</strong>{' '}
              from the database? This cannot be undone.
            </p>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => !busy && setDeleting(null)}
                disabled={busy}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: busy ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: busy
                    ? '#64748B'
                    : `linear-gradient(135deg, ${THEME.red}, #DC2626)`,
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: busy ? 'not-allowed' : 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default AdminProjects;