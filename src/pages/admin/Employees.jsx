// src/pages/admin/Employees.jsx
//
// Vision Earth HRMS — Executive Employee Management
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing Supabase queries, Realtime sync, add/edit/delete logic preserved untouched
// ✅ Filter pills (All / Active / Inactive / Admin / Staff / Company) + Search clear button
// ✅ One-tap CSV directory export + Quick Call / Email / Copy ID actions in detail modal
// ✅ Active/Inactive status toggle in inline Edit Mode

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

export const Employees = () => {
  const { theme, toggleDark } = useTheme();
  const { user, isAdmin } = useAuth();
  const dark = isDark(theme);

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [employeeToDelete, setEmployeeToDelete] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Detail modal state
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState({});
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    employee_id: '',
    name: '',
    email: '',
    password: '',
    company: '',
    department: '',
    designation: '',
    role: 'Employee',
    phone: '',
    reporting_location: 'Head Office',
    address: '',
    city: '',
    state: '',
    pincode: '',
    date_of_joining: '',
    emergency_contact: '',
  });

  const locations = [
    'Head Office',
    'Branch Office',
    'Client Site',
    'Work From Home',
    'Field Work',
  ];
  const roles = ['Employee', 'Admin', 'HR'];
  const companies = [
    'VISION EARTH CARE',
    'VISION EARTH TECHNOLOGY',
    'VISION EARTH FOUNDATION',
  ];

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
  // FETCH EMPLOYEES
  // ============================================
  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .order('name');

      if (error) throw error;
      setEmployees(data || []);
    } catch (error) {
      console.error('Error fetching employees:', error);
      toast.error('Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) fetchEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // ============================================
  // REALTIME — sync employee self-edits
  // ============================================
  useEffect(() => {
    if (!isAdmin) return;

    const channel = supabase
      .channel('employees-live-admin')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'employees' },
        (payload) => {
          try {
            if (payload.eventType === 'UPDATE' && payload.new) {
              setEmployees((prev) =>
                prev.map((e) => (e.id === payload.new.id ? payload.new : e))
              );
              setSelectedEmployee((prev) =>
                prev?.id === payload.new.id ? payload.new : prev
              );
            } else if (payload.eventType === 'INSERT' && payload.new) {
              setEmployees((prev) => {
                if (prev.some((e) => e.id === payload.new.id)) return prev;
                return [...prev, payload.new].sort((a, b) =>
                  (a.name || '').localeCompare(b.name || '')
                );
              });
            } else if (payload.eventType === 'DELETE' && payload.old) {
              setEmployees((prev) =>
                prev.filter((e) => e.id !== payload.old.id)
              );
              setSelectedEmployee((prev) =>
                prev?.id === payload.old.id ? null : prev
              );
            }
          } catch (err) {
            console.warn('Realtime handler error:', err);
          }
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {
        /* ignore */
      }
    };
  }, [isAdmin]);

  // ============================================
  // ADD EMPLOYEE
  // ============================================
  const handleAddEmployee = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    if (!formData.name || !formData.email || !formData.password) {
      toast.error('Name, Email, and Password are required');
      setSubmitting(false);
      return;
    }

    if (!formData.company) {
      toast.error('Please select a company');
      setSubmitting(false);
      return;
    }

    try {
      const { data: existingEmail } = await supabase
        .from('employees')
        .select('email')
        .eq('email', formData.email)
        .maybeSingle();

      if (existingEmail) {
        toast.error('Email already exists!');
        setSubmitting(false);
        return;
      }

      let empId = formData.employee_id;
      if (!empId) {
        const { data: allEmps } = await supabase
          .from('employees')
          .select('employee_id');

        const maxNum = (allEmps || []).reduce((max, item) => {
          const n = parseInt((item.employee_id || '').replace('EMP', ''), 10);
          return Number.isFinite(n) && n > max ? n : max;
        }, 0);

        empId = `EMP${String(maxNum + 1).padStart(3, '0')}`;
      } else {
        const { data: existingId } = await supabase
          .from('employees')
          .select('employee_id')
          .eq('employee_id', empId)
          .maybeSingle();

        if (existingId) {
          toast.error(`Employee ID ${empId} already exists!`);
          setSubmitting(false);
          return;
        }
      }

      const { error } = await supabase.from('employees').insert({
        employee_id: empId,
        name: formData.name,
        email: formData.email,
        password_hash: formData.password,
        company: formData.company,
        department: formData.department || 'N/A',
        designation: formData.designation || 'N/A',
        role: formData.role || 'Employee',
        phone: formData.phone || '',
        reporting_location: formData.reporting_location || 'Head Office',
        address: formData.address || '',
        city: formData.city || '',
        state: formData.state || '',
        pincode: formData.pincode || '',
        date_of_joining: formData.date_of_joining || null,
        emergency_contact: formData.emergency_contact || '',
        is_active: true,
      });

      if (error) {
        if (error.code === '23505') {
          toast.error('Employee ID or Email already exists.');
        } else {
          throw error;
        }
        setSubmitting(false);
        return;
      }

      toast.success(`✅ ${formData.name} added successfully!`);
      setShowAddModal(false);
      setFormData({
        employee_id: '',
        name: '',
        email: '',
        password: '',
        company: '',
        department: '',
        designation: '',
        role: 'Employee',
        phone: '',
        reporting_location: 'Head Office',
        address: '',
        city: '',
        state: '',
        pincode: '',
        date_of_joining: '',
        emergency_contact: '',
      });
      fetchEmployees();
    } catch (error) {
      console.error('Error adding employee:', error);
      toast.error(error.message || 'Failed to add employee');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // DELETE EMPLOYEE
  // ============================================
  const handleDeleteEmployee = async (employee) => {
    try {
      setSubmitting(true);

      if (employee.id === user?.id) {
        toast.error('You cannot delete your own account!');
        setSubmitting(false);
        return;
      }

      const { error } = await supabase
        .from('employees')
        .delete()
        .eq('id', employee.id);

      if (error) throw error;

      toast.success(`✅ ${employee.name} deleted successfully!`);
      setShowDeleteModal(false);
      setEmployeeToDelete(null);
      setShowDetailModal(false);
      setSelectedEmployee(null);
      fetchEmployees();
    } catch (error) {
      console.error('Error deleting employee:', error);
      toast.error(error.message || 'Failed to delete employee');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // OPEN DETAIL MODAL
  // ============================================
  const handleEmployeeClick = (employee) => {
    setSelectedEmployee(employee);
    setEditData({
      name: employee.name || '',
      company: employee.company || '',
      department: employee.department || '',
      designation: employee.designation || '',
      role: employee.role || 'Employee',
      phone: employee.phone || '',
      reporting_location: employee.reporting_location || 'Head Office',
      address: employee.address || '',
      city: employee.city || '',
      state: employee.state || '',
      pincode: employee.pincode || '',
      date_of_joining: employee.date_of_joining || '',
      emergency_contact: employee.emergency_contact || '',
      is_active: employee.is_active !== false,
    });
    setIsEditing(false);
    setShowDetailModal(true);
  };

  // ============================================
  // SAVE EDIT
  // ============================================
  const handleSaveEdit = async () => {
    if (!selectedEmployee?.id) return;

    try {
      setSaving(true);

      const updateData = {
        name: editData.name,
        company: editData.company,
        department: editData.department || 'N/A',
        designation: editData.designation || 'N/A',
        role: editData.role,
        phone: editData.phone || '',
        reporting_location: editData.reporting_location || 'Head Office',
        address: editData.address || '',
        city: editData.city || '',
        state: editData.state || '',
        pincode: editData.pincode || '',
        date_of_joining: editData.date_of_joining || null,
        emergency_contact: editData.emergency_contact || '',
        is_active: editData.is_active,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('employees')
        .update(updateData)
        .eq('id', selectedEmployee.id);

      if (error) throw error;

      toast.success('✅ Employee updated successfully!');

      const updatedEmployee = { ...selectedEmployee, ...updateData };
      setSelectedEmployee(updatedEmployee);
      setEmployees((prev) =>
        prev.map((e) => (e.id === updatedEmployee.id ? updatedEmployee : e))
      );

      setIsEditing(false);
    } catch (error) {
      console.error('Error updating employee:', error);
      toast.error(error.message || 'Failed to update employee');
    } finally {
      setSaving(false);
    }
  };

  // ============================================
  // FILTER & STATS
  // ============================================
  const totalCount = employees.length;
  const activeCount = employees.filter((e) => e.is_active !== false).length;
  const inactiveCount = employees.filter((e) => e.is_active === false).length;
  const adminCount = employees.filter(
    (e) => e.role === 'Admin' || e.role === 'admin'
  ).length;
  const empCount = employees.filter(
    (e) => e.role === 'Employee' || e.role === 'employee'
  ).length;

  const filteredEmployees = useMemo(() => {
    const s = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (activeFilter === 'active' && emp.is_active === false) return false;
      if (activeFilter === 'inactive' && emp.is_active !== false) return false;
      if (
        activeFilter === 'admin' &&
        emp.role !== 'Admin' &&
        emp.role !== 'admin'
      )
        return false;
      if (
        activeFilter === 'staff' &&
        emp.role !== 'Employee' &&
        emp.role !== 'employee'
      )
        return false;
      if (
        activeFilter.startsWith('company:') &&
        (emp.company || '').toUpperCase() !== activeFilter.replace('company:', '')
      )
        return false;

      if (!s) return true;
      return (
        emp.name?.toLowerCase().includes(s) ||
        emp.employee_id?.toLowerCase().includes(s) ||
        emp.email?.toLowerCase().includes(s) ||
        emp.department?.toLowerCase().includes(s) ||
        emp.role?.toLowerCase().includes(s) ||
        emp.company?.toLowerCase().includes(s) ||
        emp.phone?.toLowerCase().includes(s)
      );
    });
  }, [employees, search, activeFilter]);

  // ============================================
  // EXPORT CSV DIRECTORY
  // ============================================
  const handleExportCSV = () => {
    if (filteredEmployees.length === 0) {
      toast.error('No employees to export');
      return;
    }

    const headers = [
      'Employee ID',
      'Name',
      'Email',
      'Phone',
      'Company',
      'Department',
      'Designation',
      'Role',
      'Reporting Location',
      'Date of Joining',
      'Status',
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredEmployees.map((e) => [
      e.employee_id || '',
      e.name || '',
      e.email || '',
      e.phone || '',
      e.company || '',
      e.department || '',
      e.designation || '',
      e.role || 'Employee',
      e.reporting_location || '',
      e.date_of_joining || '',
      e.is_active !== false ? 'Active' : 'Inactive',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
        '\n'
      );

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `VEC_Employees_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredEmployees.length} employees to CSV`);
  };

  const handleCopyText = (label, text) => {
    if (!text || text === '—') return;
    navigator.clipboard?.writeText(text);
    toast.success(`${label} copied`);
  };

  // ============================================
  // NOT ADMIN
  // ============================================
  if (!isAdmin) {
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
          padding: '20px',
        }}
      >
        <div
          style={{
            textAlign: 'center',
            padding: '40px 24px',
            background: cardBg,
            borderRadius: THEME.radiusXl,
            border: `1px solid ${border}`,
            width: '100%',
          }}
        >
          <span style={{ fontSize: '48px', display: 'block', marginBottom: '16px' }}>
            🔒
          </span>
          <h2
            style={{
              color: textPrimary,
              marginBottom: '8px',
              fontSize: '18px',
              fontWeight: 800,
            }}
          >
            Access Denied
          </h2>
          <p style={{ color: textSecondary, fontSize: '13px' }}>
            You don't have permission to view this page.
          </p>
        </div>
      </div>
    );
  }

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
                  EMPLOYEES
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
                  STAFF DIRECTORY
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                style={{
                  padding: '9px 14px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(22, 163, 74, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontFamily: THEME.font,
                  letterSpacing: '0.2px',
                }}
              >
                <span style={{ fontSize: '14px', lineHeight: 1 }}>+</span>
                Add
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
              👥 {totalCount} total · {activeCount} active staff
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              title="Export filtered list to CSV"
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

      {/* CLEAN 4-COL STATS GRID */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '8px',
          }}
        >
          {[
            { key: 'all', value: totalCount, label: 'Total', color: '#0EA5E9' },
            { key: 'active', value: activeCount, label: 'Active', color: '#16A34A' },
            { key: 'admin', value: adminCount, label: 'Admins', color: '#F59E0B' },
            { key: 'staff', value: empCount, label: 'Staff', color: '#8B5CF6' },
          ].map((stat) => {
            const isSelected = activeFilter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() =>
                  setActiveFilter((prev) => (prev === stat.key ? 'all' : stat.key))
                }
                style={{
                  background: cardBg,
                  borderRadius: '15px',
                  padding: '12px 6px 10px',
                  textAlign: 'center',
                  border: `1.5px solid ${isSelected ? stat.color : border}`,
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
                    marginBottom: '7px',
                  }}
                />
                <div
                  style={{
                    fontSize: '20px',
                    fontWeight: 900,
                    color: textPrimary,
                    lineHeight: 1,
                    marginBottom: '4px',
                    letterSpacing: '-0.5px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {stat.value}
                </div>
                <div
                  style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    color: stat.color,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                  }}
                >
                  {stat.label}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SEARCH + COMPANY / STATUS FILTER PILLS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ position: 'relative', marginBottom: '8px' }}>
          <span
            style={{
              position: 'absolute',
              left: '14px',
              top: '50%',
              transform: 'translateY(-50%)',
              fontSize: '14px',
              color: textMuted,
              pointerEvents: 'none',
            }}
          >
            🔍
          </span>
          <input
            type="text"
            placeholder="Search name, ID, email, phone, company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 36px 12px 40px',
              borderRadius: '14px',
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
                fontSize: '14px',
                cursor: 'pointer',
                padding: '4px',
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Filter Pills Row */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            paddingBottom: '4px',
          }}
        >
          {[
            { key: 'all', label: `All (${totalCount})` },
            { key: 'active', label: `Active (${activeCount})` },
            ...(inactiveCount > 0
              ? [{ key: 'inactive', label: `Inactive (${inactiveCount})` }]
              : []),
            ...companies.map((c) => ({
              key: `company:${c}`,
              label: c.replace('VISION EARTH ', 'VE '),
            })),
          ].map((pill) => {
            const active = activeFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setActiveFilter(pill.key)}
                style={{
                  padding: '5px 11px',
                  borderRadius: '999px',
                  border: `1px solid ${active ? '#16A34A' : border}`,
                  background: active
                    ? 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)'
                    : cardBg,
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

      {/* EMPLOYEE LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '50%',
                border: `3px solid ${border}`,
                borderTopColor: '#16A34A',
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto',
              }}
            />
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
            }}
          >
            <div style={{ fontSize: '44px', marginBottom: '12px' }}>👤</div>
            <p
              style={{
                fontSize: '14px',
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
            const isAdminRole = emp.role === 'Admin' || emp.role === 'admin';
            const isInactive = emp.is_active === false;

            return (
              <div
                key={emp.id}
                onClick={() => handleEmployeeClick(emp)}
                style={{
                  background: cardBg,
                  borderRadius: THEME.radiusLg,
                  padding: '14px',
                  marginBottom: '10px',
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  opacity: isInactive ? 0.72 : 1,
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
                    width: '46px',
                    height: '46px',
                    borderRadius: '50%',
                    background: isAdminRole
                      ? 'linear-gradient(135deg, #F59E0B, #D97706)'
                      : 'linear-gradient(135deg, #16A34A, #15803D)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '18px',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    flexShrink: 0,
                    boxShadow: isAdminRole
                      ? '0 4px 10px rgba(245,158,11,0.3)'
                      : '0 4px 10px rgba(22,163,74,0.3)',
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
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {emp.name}
                    </span>
                    {isInactive && (
                      <span
                        style={{
                          fontSize: '8.5px',
                          fontWeight: 800,
                          padding: '1px 6px',
                          borderRadius: '6px',
                          background: 'rgba(239, 68, 68, 0.14)',
                          color: '#EF4444',
                          flexShrink: 0,
                        }}
                      >
                        INACTIVE
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '10px',
                      color: textMuted,
                      fontWeight: 600,
                      display: 'flex',
                      gap: '6px',
                      flexWrap: 'wrap',
                      marginBottom: '4px',
                    }}
                  >
                    <span>{emp.employee_id}</span>
                    <span>·</span>
                    <span>{emp.department || 'N/A'}</span>
                  </div>

                  {emp.company && (
                    <div style={{ marginBottom: '4px' }}>
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: '6px',
                          background: 'rgba(139,92,246,0.12)',
                          color: THEME.purple,
                          display: 'inline-block',
                          textTransform: 'uppercase',
                          letterSpacing: '0.3px',
                        }}
                      >
                        {emp.company}
                      </span>
                    </div>
                  )}

                  <div
                    style={{
                      fontSize: '10px',
                      color: textMuted,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {emp.email}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    gap: '5px',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: THEME.radiusPill,
                      fontSize: '9px',
                      fontWeight: 800,
                      background: isAdminRole
                        ? THEME.amber + '18'
                        : THEME.blue + '18',
                      color: isAdminRole ? THEME.amber : THEME.blue,
                      border: `1px solid ${
                        isAdminRole ? THEME.amber + '30' : THEME.blue + '30'
                      }`,
                      letterSpacing: '0.3px',
                    }}
                  >
                    {emp.role || 'Employee'}
                  </span>

                  <span
                    style={{
                      fontSize: '11px',
                      color: textMuted,
                      fontWeight: 700,
                    }}
                  >
                    View →
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* EMPLOYEE DETAIL MODAL */}
      {showDetailModal && selectedEmployee && (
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
          onClick={() => {
            setShowDetailModal(false);
            setSelectedEmployee(null);
            setIsEditing(false);
          }}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '0',
              maxWidth: '440px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              border: `1px solid ${border}`,
              boxShadow: '0 20px 60px rgba(2, 6, 23, 0.55)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                background: dark
                  ? 'linear-gradient(145deg, #1E293B 0%, #143326 100%)'
                  : 'linear-gradient(145deg, #FFFFFF 0%, #ECFDF5 100%)',
                padding: '22px 20px 18px',
                borderBottom: `1px solid ${border}`,
                position: 'relative',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setShowDetailModal(false);
                  setSelectedEmployee(null);
                  setIsEditing(false);
                }}
                style={{
                  position: 'absolute',
                  top: '14px',
                  right: '14px',
                  fontSize: '20px',
                  color: textMuted,
                  cursor: 'pointer',
                  background: 'none',
                  border: 'none',
                  padding: '4px 8px',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    background:
                      selectedEmployee.role === 'Admin'
                        ? 'linear-gradient(135deg, #F59E0B, #D97706)'
                        : 'linear-gradient(135deg, #16A34A, #15803D)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '26px',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    flexShrink: 0,
                    boxShadow: '0 6px 16px rgba(22, 163, 74, 0.3)',
                    border: '3px solid #FFFFFF',
                  }}
                >
                  {selectedEmployee.name?.charAt(0).toUpperCase() || '?'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '18px',
                      fontWeight: 800,
                      color: textPrimary,
                      lineHeight: 1.2,
                      marginBottom: '4px',
                    }}
                  >
                    {selectedEmployee.name}
                  </div>
                  <div
                    style={{
                      fontSize: '12px',
                      color: textSecondary,
                      fontWeight: 600,
                      marginBottom: '6px',
                    }}
                  >
                    {selectedEmployee.employee_id}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: '6px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: THEME.radiusPill,
                        fontSize: '9px',
                        fontWeight: 800,
                        background:
                          selectedEmployee.role === 'Admin'
                            ? THEME.amber + '20'
                            : THEME.blue + '20',
                        color:
                          selectedEmployee.role === 'Admin'
                            ? THEME.amber
                            : THEME.blue,
                        letterSpacing: '0.3px',
                      }}
                    >
                      {selectedEmployee.role || 'Employee'}
                    </span>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: THEME.radiusPill,
                        fontSize: '9px',
                        fontWeight: 800,
                        background:
                          selectedEmployee.is_active !== false
                            ? 'rgba(22, 163, 74, 0.16)'
                            : THEME.red + '20',
                        color:
                          selectedEmployee.is_active !== false
                            ? '#16A34A'
                            : THEME.red,
                        letterSpacing: '0.3px',
                      }}
                    >
                      {selectedEmployee.is_active !== false
                        ? 'Active'
                        : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Admin Contact & Copy Bar */}
              {!isEditing && (
                <div
                  style={{
                    display: 'flex',
                    gap: '8px',
                    marginTop: '14px',
                  }}
                >
                  {selectedEmployee.phone && (
                    <a
                      href={`tel:${selectedEmployee.phone}`}
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: '10px',
                        background: surfaceBg,
                        border: `1px solid ${border}`,
                        color: textPrimary,
                        fontSize: '11px',
                        fontWeight: 800,
                        textDecoration: 'none',
                        textAlign: 'center',
                      }}
                    >
                      📞 Call
                    </a>
                  )}
                  {selectedEmployee.email && (
                    <a
                      href={`mailto:${selectedEmployee.email}`}
                      style={{
                        flex: 1,
                        padding: '7px 10px',
                        borderRadius: '10px',
                        background: surfaceBg,
                        border: `1px solid ${border}`,
                        color: textPrimary,
                        fontSize: '11px',
                        fontWeight: 800,
                        textDecoration: 'none',
                        textAlign: 'center',
                      }}
                    >
                      ✉️ Email
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText('Employee ID', selectedEmployee.employee_id)
                    }
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: '10px',
                      background: surfaceBg,
                      border: `1px solid ${border}`,
                      color: textPrimary,
                      fontSize: '11px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: THEME.font,
                    }}
                  >
                    📋 Copy ID
                  </button>
                </div>
              )}
            </div>

            <div style={{ padding: '20px' }}>
              {!isEditing ? (
                <>
                  <SectionLabel text="Basic Info" dark={dark} border={border} />
                  <DetailRow
                    label="Employee ID"
                    value={selectedEmployee.employee_id || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                    locked
                  />
                  <DetailRow
                    label="Company"
                    value={selectedEmployee.company || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Department"
                    value={selectedEmployee.department || 'N/A'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Designation"
                    value={selectedEmployee.designation || 'N/A'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Role"
                    value={selectedEmployee.role || 'Employee'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Email"
                    value={selectedEmployee.email || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                    locked
                  />
                  <DetailRow
                    label="Phone"
                    value={selectedEmployee.phone || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />

                  <SectionLabel text="Location" dark={dark} border={border} />
                  <DetailRow
                    label="Reporting Location"
                    value={selectedEmployee.reporting_location || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Address"
                    value={selectedEmployee.address || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="City"
                    value={selectedEmployee.city || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="State"
                    value={selectedEmployee.state || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Pincode"
                    value={selectedEmployee.pincode || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />

                  <SectionLabel text="Other" dark={dark} border={border} />
                  <DetailRow
                    label="Date of Joining"
                    value={
                      selectedEmployee.date_of_joining
                        ? new Date(
                            selectedEmployee.date_of_joining
                          ).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            timeZone: 'Asia/Kolkata',
                          })
                        : '—'
                    }
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                  />
                  <DetailRow
                    label="Emergency Contact"
                    value={selectedEmployee.emergency_contact || '—'}
                    dark={dark}
                    textPrimary={textPrimary}
                    textSecondary={textSecondary}
                    border={border}
                    isLast
                  />

                  <div
                    style={{
                      display: 'flex',
                      gap: '10px',
                      marginTop: '20px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setIsEditing(true)}
                      style={{
                        flex: 1,
                        padding: '13px',
                        borderRadius: THEME.radiusMd,
                        border: 'none',
                        background:
                          'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '13px',
                        cursor: 'pointer',
                        boxShadow: '0 4px 14px rgba(22, 163, 74, 0.35)',
                        fontFamily: THEME.font,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        letterSpacing: '0.3px',
                      }}
                    >
                      ✏️ Edit
                    </button>
                    {selectedEmployee.id !== user?.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setEmployeeToDelete(selectedEmployee);
                          setShowDeleteModal(true);
                        }}
                        style={{
                          flex: 1,
                          padding: '13px',
                          borderRadius: THEME.radiusMd,
                          border: 'none',
                          background: `linear-gradient(135deg, ${THEME.red}, #DC2626)`,
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '13px',
                          cursor: 'pointer',
                          boxShadow: '0 4px 14px rgba(239,68,68,0.35)',
                          fontFamily: THEME.font,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          letterSpacing: '0.3px',
                        }}
                      >
                        🗑️ Delete
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      fontSize: '11px',
                      color: '#16A34A',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px',
                      marginBottom: '14px',
                      padding: '6px 12px',
                      background: 'rgba(22, 163, 74, 0.14)',
                      borderRadius: '8px',
                      textAlign: 'center',
                    }}
                  >
                    Editing Mode
                  </div>

                  <EditInput
                    label="Name"
                    value={editData.name}
                    onChange={(v) => setEditData({ ...editData, name: v })}
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditSelect
                    label="Company"
                    value={editData.company}
                    onChange={(v) => setEditData({ ...editData, company: v })}
                    options={['', ...companies]}
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditInput
                    label="Department"
                    value={editData.department}
                    onChange={(v) => setEditData({ ...editData, department: v })}
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditInput
                    label="Designation"
                    value={editData.designation}
                    onChange={(v) =>
                      setEditData({ ...editData, designation: v })
                    }
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                    }}
                  >
                    <EditSelect
                      label="Role"
                      value={editData.role}
                      onChange={(v) => setEditData({ ...editData, role: v })}
                      options={roles}
                      cardBg={cardBg}
                      textPrimary={textPrimary}
                      textMuted={textMuted}
                      border={border}
                    />

                    <div style={{ marginBottom: '14px' }}>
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
                        Account Status
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setEditData({
                            ...editData,
                            is_active: !editData.is_active,
                          })
                        }
                        style={{
                          width: '100%',
                          padding: '11px 12px',
                          borderRadius: THEME.radiusMd,
                          border: `1px solid ${
                            editData.is_active
                              ? 'rgba(22, 163, 74, 0.4)'
                              : 'rgba(239, 68, 68, 0.4)'
                          }`,
                          background: editData.is_active
                            ? 'rgba(22, 163, 74, 0.14)'
                            : 'rgba(239, 68, 68, 0.14)',
                          color: editData.is_active ? '#16A34A' : '#EF4444',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          fontFamily: THEME.font,
                        }}
                      >
                        {editData.is_active ? '✓ Active' : '✕ Inactive'}
                      </button>
                    </div>
                  </div>

                  <EditInput
                    label="Phone"
                    value={editData.phone}
                    onChange={(v) => setEditData({ ...editData, phone: v })}
                    type="tel"
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditSelect
                    label="Reporting Location"
                    value={editData.reporting_location}
                    onChange={(v) =>
                      setEditData({ ...editData, reporting_location: v })
                    }
                    options={locations}
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditInput
                    label="Address"
                    value={editData.address}
                    onChange={(v) => setEditData({ ...editData, address: v })}
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '10px',
                    }}
                  >
                    <EditInput
                      label="City"
                      value={editData.city}
                      onChange={(v) => setEditData({ ...editData, city: v })}
                      cardBg={cardBg}
                      textPrimary={textPrimary}
                      textMuted={textMuted}
                      border={border}
                    />
                    <EditInput
                      label="State"
                      value={editData.state}
                      onChange={(v) => setEditData({ ...editData, state: v })}
                      cardBg={cardBg}
                      textPrimary={textPrimary}
                      textMuted={textMuted}
                      border={border}
                    />
                  </div>

                  <EditInput
                    label="Pincode"
                    value={editData.pincode}
                    onChange={(v) => setEditData({ ...editData, pincode: v })}
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditInput
                    label="Date of Joining"
                    value={editData.date_of_joining}
                    onChange={(v) =>
                      setEditData({ ...editData, date_of_joining: v })
                    }
                    type="date"
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <EditInput
                    label="Emergency Contact"
                    value={editData.emergency_contact}
                    onChange={(v) =>
                      setEditData({ ...editData, emergency_contact: v })
                    }
                    cardBg={cardBg}
                    textPrimary={textPrimary}
                    textMuted={textMuted}
                    border={border}
                  />

                  <div
                    style={{
                      display: 'flex',
                      gap: '10px',
                      marginTop: '16px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setEditData({
                          name: selectedEmployee.name || '',
                          company: selectedEmployee.company || '',
                          department: selectedEmployee.department || '',
                          designation: selectedEmployee.designation || '',
                          role: selectedEmployee.role || 'Employee',
                          phone: selectedEmployee.phone || '',
                          reporting_location:
                            selectedEmployee.reporting_location || 'Head Office',
                          address: selectedEmployee.address || '',
                          city: selectedEmployee.city || '',
                          state: selectedEmployee.state || '',
                          pincode: selectedEmployee.pincode || '',
                          date_of_joining: selectedEmployee.date_of_joining || '',
                          emergency_contact:
                            selectedEmployee.emergency_contact || '',
                          is_active: selectedEmployee.is_active !== false,
                        });
                      }}
                      disabled={saving}
                      style={{
                        flex: 1,
                        padding: '12px',
                        borderRadius: THEME.radiusMd,
                        border: `1px solid ${border}`,
                        background: 'transparent',
                        color: textSecondary,
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        fontFamily: THEME.font,
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEdit}
                      disabled={saving}
                      style={{
                        flex: 1,
                        padding: '12px',
                        borderRadius: THEME.radiusMd,
                        border: 'none',
                        background: saving
                          ? '#64748B'
                          : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '13px',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        boxShadow: saving
                          ? 'none'
                          : '0 4px 14px rgba(22, 163, 74, 0.35)',
                        fontFamily: THEME.font,
                        letterSpacing: '0.3px',
                      }}
                    >
                      {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD EMPLOYEE MODAL */}
      {showAddModal && (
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
            overflowY: 'auto',
          }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '480px',
              width: '100%',
              maxHeight: '90vh',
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
                alignItems: 'center',
                marginBottom: '20px',
              }}
            >
              <h3
                style={{
                  fontSize: '18px',
                  fontWeight: 800,
                  color: textPrimary,
                  margin: 0,
                }}
              >
                Add Employee
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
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

            <form onSubmit={handleAddEmployee}>
              <EditInput
                label="Employee ID (Optional)"
                value={formData.employee_id}
                onChange={(v) => setFormData({ ...formData, employee_id: v })}
                placeholder="Auto-generated if left blank"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Full Name *"
                value={formData.name}
                onChange={(v) => setFormData({ ...formData, name: v })}
                placeholder="Enter full name"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Email *"
                value={formData.email}
                onChange={(v) => setFormData({ ...formData, email: v })}
                type="email"
                placeholder="Enter email address"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Password *"
                value={formData.password}
                onChange={(v) => setFormData({ ...formData, password: v })}
                placeholder="Set initial password (min 6 chars)"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditSelect
                label="Company *"
                value={formData.company}
                onChange={(v) => setFormData({ ...formData, company: v })}
                options={['', ...companies]}
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
                placeholder="— Select Company —"
              />

              <EditInput
                label="Department"
                value={formData.department}
                onChange={(v) => setFormData({ ...formData, department: v })}
                placeholder="e.g., IT, HR, Finance"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Designation"
                value={formData.designation}
                onChange={(v) => setFormData({ ...formData, designation: v })}
                placeholder="e.g., Software Engineer"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditSelect
                label="Role"
                value={formData.role}
                onChange={(v) => setFormData({ ...formData, role: v })}
                options={roles}
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Phone"
                value={formData.phone}
                onChange={(v) => setFormData({ ...formData, phone: v })}
                type="tel"
                placeholder="Enter phone number"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditSelect
                label="Reporting Location"
                value={formData.reporting_location}
                onChange={(v) =>
                  setFormData({ ...formData, reporting_location: v })
                }
                options={locations}
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Date of Joining"
                value={formData.date_of_joining}
                onChange={(v) =>
                  setFormData({ ...formData, date_of_joining: v })
                }
                type="date"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Address"
                value={formData.address}
                onChange={(v) => setFormData({ ...formData, address: v })}
                placeholder="Enter address"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                }}
              >
                <EditInput
                  label="City"
                  value={formData.city}
                  onChange={(v) => setFormData({ ...formData, city: v })}
                  placeholder="City"
                  cardBg={cardBg}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                />
                <EditInput
                  label="State"
                  value={formData.state}
                  onChange={(v) => setFormData({ ...formData, state: v })}
                  placeholder="State"
                  cardBg={cardBg}
                  textPrimary={textPrimary}
                  textMuted={textMuted}
                  border={border}
                />
              </div>

              <EditInput
                label="Pincode"
                value={formData.pincode}
                onChange={(v) => setFormData({ ...formData, pincode: v })}
                placeholder="Enter pincode"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <EditInput
                label="Emergency Contact"
                value={formData.emergency_contact}
                onChange={(v) =>
                  setFormData({ ...formData, emergency_contact: v })
                }
                placeholder="Emergency contact number"
                cardBg={cardBg}
                textPrimary={textPrimary}
                textMuted={textMuted}
                border={border}
              />

              <button
                type="submit"
                disabled={submitting}
                style={{
                  width: '100%',
                  padding: '14px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: submitting
                    ? '#64748B'
                    : 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  boxShadow: submitting
                    ? 'none'
                    : '0 4px 14px rgba(22, 163, 74, 0.35)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                  marginTop: '8px',
                }}
              >
                {submitting ? 'Adding...' : 'Add Employee'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {showDeleteModal && employeeToDelete && (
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
            zIndex: 1100,
          }}
          onClick={() => {
            setShowDeleteModal(false);
            setEmployeeToDelete(null);
          }}
        >
          <div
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
            onClick={(e) => e.stopPropagation()}
          >
            <span
              style={{
                fontSize: '48px',
                display: 'block',
                marginBottom: '12px',
              }}
            >
              ⚠️
            </span>
            <h3
              style={{
                fontSize: '18px',
                fontWeight: 800,
                color: textPrimary,
                marginBottom: '8px',
              }}
            >
              Delete Employee?
            </h3>
            <p
              style={{
                fontSize: '13px',
                color: textSecondary,
                marginBottom: '20px',
                lineHeight: 1.5,
              }}
            >
              Are you sure you want to delete{' '}
              <strong style={{ color: textPrimary }}>
                {employeeToDelete.name}
              </strong>
              ?
              <br />
              <span style={{ fontSize: '11px', color: THEME.red }}>
                This action cannot be undone.
              </span>
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setEmployeeToDelete(null);
                }}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: `1px solid ${border}`,
                  background: 'transparent',
                  color: textSecondary,
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteEmployee(employeeToDelete)}
                disabled={submitting}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: THEME.radiusMd,
                  border: 'none',
                  background: submitting
                    ? '#64748B'
                    : `linear-gradient(135deg, ${THEME.red}, #DC2626)`,
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  boxShadow: submitting
                    ? 'none'
                    : '0 4px 14px rgba(239,68,68,0.4)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {submitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

// ============================================
// HELPER COMPONENTS
// ============================================
const SectionLabel = ({ text, dark, border }) => (
  <div
    style={{
      fontSize: '10px',
      fontWeight: 800,
      color: dark ? '#94A3B8' : THEME.textMuted,
      textTransform: 'uppercase',
      letterSpacing: '0.6px',
      marginTop: '4px',
      marginBottom: '8px',
      paddingBottom: '4px',
      borderBottom: `1px solid ${border}`,
    }}
  >
    {text}
  </div>
);

const DetailRow = ({
  label,
  value,
  dark,
  textPrimary,
  textSecondary,
  border,
  locked,
  isLast,
}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '10px 0',
      borderBottom: isLast ? 'none' : `1px solid ${border}`,
      gap: '12px',
    }}
  >
    <div
      style={{
        fontSize: '11px',
        fontWeight: 700,
        color: textSecondary,
        flexShrink: 0,
      }}
    >
      {label}
    </div>
    <div
      style={{
        fontSize: '12px',
        fontWeight: 700,
        color: textPrimary,
        textAlign: 'right',
        wordBreak: 'break-word',
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
      }}
    >
      {value}
      {locked && (
        <span
          style={{
            fontSize: '10px',
            color: dark ? '#64748B' : '#94A3B8',
          }}
          title="Read-only"
        >
          🔒
        </span>
      )}
    </div>
  </div>
);

const EditInput = ({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  cardBg,
  textPrimary,
  textMuted,
  border,
}) => (
  <div style={{ marginBottom: '14px' }}>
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
      {label}
    </label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        width: '100%',
        padding: '11px 14px',
        borderRadius: THEME.radiusMd,
        border: `1px solid ${border}`,
        background: cardBg,
        color: textPrimary,
        fontSize: '13px',
        fontWeight: 600,
        outline: 'none',
        fontFamily: THEME.font,
        boxSizing: 'border-box',
      }}
    />
  </div>
);

const EditSelect = ({
  label,
  value,
  onChange,
  options,
  cardBg,
  textPrimary,
  textMuted,
  border,
  placeholder,
}) => (
  <div style={{ marginBottom: '14px' }}>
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
      {label}
    </label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        width: '100%',
        padding: '11px 14px',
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
        paddingRight: '38px',
        boxSizing: 'border-box',
      }}
    >
      {options.map((opt, i) => (
        <option key={i} value={opt}>
          {opt === '' && placeholder ? placeholder : opt}
        </option>
      ))}
    </select>
  </div>
);

export default Employees;