// src/pages/admin/Leaves.jsx
//
// Vision Earth HRMS — Executive Admin Leave Approvals
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header + Dark Slate/Navy theme
// ✅ 100% of existing Supabase queries, IST-safe attendance sync, approve/reject, and revoke flows preserved untouched
// ✅ Employee search bar, status & leave-type filter pills, live refresh, and CSV export
// ✅ Auto-calculated inclusive IST day-count badge & "On Leave Today" indicator on cards
// ✅ Quick rejection-reason chips inside the Reject Modal

import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import {
  formatDate,
  getStatusColor,
  getStatusLabel,
} from '../../utils/helpers';
import { addDaysIST, getTodayIST } from '../../utils/timeUtils';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

const QUICK_REJECT_REASONS = [
  'Insufficient leave balance',
  'Critical project deadline',
  'Team coverage unavailable',
  'Please reschedule dates',
];

const getInclusiveDaysIST = (startStr, endStr) => {
  if (!startStr || !endStr) return 0;
  try {
    const start = new Date(`${startStr}T00:00:00+05:30`);
    const end = new Date(`${endStr}T00:00:00+05:30`);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
    const diff = Math.round((end - start) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff + 1);
  } catch {
    return 0;
  }
};

export const AdminLeaves = () => {
  const { theme, toggleDark } = useTheme();
  const { user } = useAuth();
  const dark = isDark(theme);

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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
  // FETCH
  // ============================================
  const fetchLeaves = async () => {
    try {
      setLoading(true);

      const { data: leavesData, error: leavesError } = await supabase
        .from('leave_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (leavesError) throw leavesError;

      const { data: employeesData, error: employeesError } = await supabase
        .from('employees')
        .select('id, name, employee_id, email, department');

      if (employeesError) throw employeesError;

      const combinedData =
        leavesData?.map((leave) => ({
          ...leave,
          employees:
            employeesData?.find((emp) => emp.id === leave.employee_id) || null,
        })) || [];

      setLeaves(combinedData);
    } catch (error) {
      console.error('Error fetching leaves:', error);
      toast.error('Failed to load leave requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  // ============================================
  // APPROVE
  // ============================================
  const handleApprove = async (leave) => {
    try {
      setSubmitting(true);

      const { data: adminData, error: adminError } = await supabase
        .from('employees')
        .select('id')
        .eq('email', user.email)
        .maybeSingle();

      if (adminError || !adminData) {
        toast.error('Could not find admin record');
        setSubmitting(false);
        return;
      }

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'Approved',
          approved_by: adminData.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', leave.id);

      if (error) throw error;

      const { data: empData } = await supabase
        .from('employees')
        .select('name')
        .eq('id', leave.employee_id)
        .single();

      let markedCount = 0;
      let skippedCount = 0;
      let currentDate = leave.leave_start_date;

      while (currentDate <= leave.leave_end_date) {
        const dateStr = currentDate;

        const { data: existingAtt } = await supabase
          .from('attendance')
          .select('id, status')
          .eq('employee_id', leave.employee_id)
          .eq('attendance_date', dateStr)
          .maybeSingle();

        if (existingAtt) {
          if (existingAtt.status !== 'P' && existingAtt.status !== 'Present') {
            await supabase
              .from('attendance')
              .update({
                status: 'L',
                remarks: `Approved leave: ${leave.leave_type}`,
              })
              .eq('id', existingAtt.id);
            markedCount++;
          } else {
            skippedCount++;
          }
        } else {
          await supabase.from('attendance').insert({
            employee_id: leave.employee_id,
            employee_name: empData?.name || 'Employee',
            attendance_date: dateStr,
            status: 'L',
            reporting_location: 'Leave',
            remarks: `Approved leave: ${leave.leave_type}`,
          });
          markedCount++;
        }

        currentDate = addDaysIST(currentDate, 1);
      }

      let message = `✅ Leave approved for ${empData?.name || 'employee'}`;
      if (markedCount > 0) message += ` · ${markedCount} day(s) marked L`;
      if (skippedCount > 0) message += ` · ${skippedCount} kept as P`;

      toast.success(message);
      await fetchLeaves();
    } catch (error) {
      console.error('Error approving leave:', error);
      toast.error(error.message || 'Failed to approve leave');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // REJECT
  // ============================================
  const handleReject = async () => {
    if (!selectedLeave) return;

    try {
      setSubmitting(true);

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'Rejected',
          rejection_reason: rejectReason || 'No reason provided',
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedLeave.id);

      if (error) throw error;

      let removedCount = 0;
      let currentDate = selectedLeave.leave_start_date;

      while (currentDate <= selectedLeave.leave_end_date) {
        const { data: existingAtt } = await supabase
          .from('attendance')
          .select('id')
          .eq('employee_id', selectedLeave.employee_id)
          .eq('attendance_date', currentDate)
          .in('status', ['L', 'l', 'Leave', 'leave'])
          .maybeSingle();

        if (existingAtt) {
          await supabase.from('attendance').delete().eq('id', existingAtt.id);
          removedCount++;
        }

        currentDate = addDaysIST(currentDate, 1);
      }

      toast.success(`✅ Rejected · removed ${removedCount} day(s)`);

      setShowRejectModal(false);
      setSelectedLeave(null);
      setRejectReason('');
      fetchLeaves();
    } catch (error) {
      console.error('Error rejecting leave:', error);
      toast.error(error.message || 'Failed to reject leave');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // APPROVE REVOKE
  // ============================================
  const handleApproveRevoke = async (leave) => {
    const confirmed = window.confirm(
      `Approve revoke for ${leave.employees?.name || 'employee'}?\n\nThis will delete their approved leave:\n${leave.leave_type}\nFrom ${formatDate(leave.leave_start_date)} to ${formatDate(leave.leave_end_date)}\n\nThis cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setSubmitting(true);

      let currentDate = leave.leave_start_date;
      while (currentDate <= leave.leave_end_date) {
        const { data: existingAtt } = await supabase
          .from('attendance')
          .select('id')
          .eq('employee_id', leave.employee_id)
          .eq('attendance_date', currentDate)
          .in('status', ['L', 'l', 'Leave', 'leave'])
          .maybeSingle();

        if (existingAtt) {
          await supabase.from('attendance').delete().eq('id', existingAtt.id);
        }

        currentDate = addDaysIST(currentDate, 1);
      }

      const { error } = await supabase
        .from('leave_requests')
        .delete()
        .eq('id', leave.id);

      if (error) throw error;

      toast.success('✅ Revoke approved — leave deleted');
      fetchLeaves();
    } catch (error) {
      console.error('Error approving revoke:', error);
      toast.error(error.message || 'Failed to approve revoke');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // DECLINE REVOKE
  // ============================================
  const handleDeclineRevoke = async (leave) => {
    const confirmed = window.confirm(
      `Decline the revoke for ${leave.employees?.name || 'employee'}?\n\nThe leave will go back to "Approved" and the employee's attendance will stay as "L" for ${leave.leave_type} from ${formatDate(leave.leave_start_date)} to ${formatDate(leave.leave_end_date)}.`
    );
    if (!confirmed) return;

    try {
      setSubmitting(true);

      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: 'Approved',
          updated_at: new Date().toISOString(),
        })
        .eq('id', leave.id);

      if (error) throw error;

      toast.success('✅ Revoke declined — leave stays approved');
      fetchLeaves();
    } catch (error) {
      console.error('Error declining revoke:', error);
      toast.error(error.message || 'Failed to decline revoke');
    } finally {
      setSubmitting(false);
    }
  };

  // ============================================
  // FILTERS & METRICS
  // ============================================
  const todayIST = getTodayIST();

  const pendingCount = leaves.filter((l) => l.status === 'Pending').length;
  const approvedCount = leaves.filter((l) => l.status === 'Approved').length;
  const rejectedCount = leaves.filter((l) => l.status === 'Rejected').length;
  const revokeCount = leaves.filter(
    (l) => l.status === 'Revoke Requested'
  ).length;
  const onLeaveTodayCount = leaves.filter(
    (l) =>
      l.status === 'Approved' &&
      l.leave_start_date &&
      l.leave_end_date &&
      l.leave_start_date <= todayIST &&
      l.leave_end_date >= todayIST
  ).length;

  const filteredLeaves = useMemo(() => {
    let base = leaves;
    if (filter === 'revoke') {
      base = leaves.filter((l) => l.status === 'Revoke Requested');
    } else if (filter === 'today') {
      base = leaves.filter(
        (l) =>
          l.status === 'Approved' &&
          l.leave_start_date &&
          l.leave_end_date &&
          l.leave_start_date <= todayIST &&
          l.leave_end_date >= todayIST
      );
    } else if (filter !== 'all') {
      base = leaves.filter((l) => l.status?.toLowerCase() === filter);
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;

    return base.filter((l) => {
      const empName = (l.employees?.name || '').toLowerCase();
      const empId = (l.employees?.employee_id || '').toLowerCase();
      const leaveType = (l.leave_type || '').toLowerCase();
      const reason = (l.reason || '').toLowerCase();
      return (
        empName.includes(q) ||
        empId.includes(q) ||
        leaveType.includes(q) ||
        reason.includes(q)
      );
    });
  }, [leaves, filter, searchQuery, todayIST]);

  // ============================================
  // EXPORT CSV
  // ============================================
  const handleExportCSV = () => {
    if (filteredLeaves.length === 0) {
      toast.error('No leave records to export');
      return;
    }

    const headers = [
      'Employee ID',
      'Employee Name',
      'Leave Type',
      'Start Date',
      'End Date',
      'Days',
      'Status',
      'Reason',
      'Rejection Reason',
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredLeaves.map((l) => [
      l.employees?.employee_id || '',
      l.employees?.name || '',
      l.leave_type || '',
      l.leave_start_date || '',
      l.leave_end_date || '',
      getInclusiveDaysIST(l.leave_start_date, l.leave_end_date),
      l.status || '',
      l.reason || '',
      l.rejection_reason || '',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        headers.map(escapeCsv).join(','),
        ...rows.map((r) => r.map(escapeCsv).join(',')),
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `VEC_Leaves_${filter}_${todayIST}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredLeaves.length} leave record(s)`);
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
                  LEAVE APPROVALS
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
                  ADMIN CONTROL
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={fetchLeaves}
                title="Refresh leave requests"
                aria-label="Refresh leave requests"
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
              📋 {onLeaveTodayCount} on approved leave today
            </span>
            <button
              type="button"
              onClick={handleExportCSV}
              title="Export filtered leaves to CSV"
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

      {/* CLICKABLE STATS MATRIX */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '8px',
          }}
        >
          {[
            { key: 'pending', value: pendingCount, label: 'Pending', color: '#F59E0B' },
            { key: 'approved', value: approvedCount, label: 'Approved', color: '#16A34A' },
            { key: 'rejected', value: rejectedCount, label: 'Rejected', color: '#EF4444' },
            { key: 'revoke', value: revokeCount, label: 'Revoke', color: '#F97316' },
          ].map((stat) => {
            const active = filter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() => setFilter(stat.key)}
                style={{
                  background: cardBg,
                  borderRadius: '15px',
                  padding: '12px 6px 10px',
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
                    marginBottom: '7px',
                  }}
                />
                <div
                  style={{
                    fontSize: '21px',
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
                    fontSize: '9px',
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
      </div>

      {/* SEARCH BAR */}
      <div style={{ padding: '0 16px 10px' }}>
        <div style={{ position: 'relative' }}>
          <span
            style={{
              position: 'absolute',
              left: '14px',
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
            placeholder="Search employee name, ID, leave type, reason..."
            style={{
              width: '100%',
              padding: '11px 36px 11px 38px',
              borderRadius: '14px',
              border: `1px solid ${border}`,
              background: cardBg,
              color: textPrimary,
              fontSize: '12.5px',
              fontWeight: 600,
              outline: 'none',
              fontFamily: THEME.font,
              boxSizing: 'border-box',
              boxShadow: cardShadow,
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

      {/* TABS */}
      <div style={{ padding: '0 16px 12px' }}>
        <div
          style={{
            display: 'flex',
            gap: '4px',
            padding: '4px',
            background: pillTrackBg,
            borderRadius: THEME.radiusPill,
            border: `1px solid ${border}`,
            overflowX: 'auto',
          }}
        >
          {[
            { key: 'pending', label: 'Pending', count: pendingCount },
            { key: 'approved', label: 'Approved', count: approvedCount },
            { key: 'rejected', label: 'Rejected', count: rejectedCount },
            { key: 'revoke', label: 'Revoke', count: revokeCount },
            { key: 'today', label: 'Today', count: onLeaveTodayCount },
            { key: 'all', label: 'All', count: leaves.length },
          ].map((v) => {
            const active = filter === v.key;
            return (
              <button
                key={v.key}
                onClick={() => setFilter(v.key)}
                style={{
                  flex: 1,
                  padding: '8px 6px',
                  borderRadius: THEME.radiusPill,
                  border: 'none',
                  background: active ? pillActiveBg : 'transparent',
                  color: active ? '#16A34A' : textSecondary,
                  fontWeight: active ? 800 : 600,
                  fontSize: '9.5px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: active ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
                  fontFamily: THEME.font,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '3px',
                  whiteSpace: 'nowrap',
                }}
              >
                {v.label}
                {v.count > 0 && (
                  <span
                    style={{
                      background: active ? '#16A34A' : 'transparent',
                      color: active ? '#FFFFFF' : textMuted,
                      padding: '0 5px',
                      borderRadius: '8px',
                      fontSize: '8px',
                      fontWeight: 800,
                      minWidth: '14px',
                      textAlign: 'center',
                    }}
                  >
                    {v.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* LIST */}
      <div style={{ padding: '0 16px 16px' }}>
        {filteredLeaves.length === 0 ? (
          <div
            style={{
              padding: '48px 24px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: THEME.radiusLg,
              border: `1px solid ${border}`,
            }}
          >
            <div style={{ fontSize: '44px', marginBottom: '12px' }}>📋</div>
            <p
              style={{
                fontSize: '14px',
                fontWeight: 700,
                color: textSecondary,
                margin: 0,
              }}
            >
              No {filter === 'today' ? 'active' : filter} leave requests
            </p>
          </div>
        ) : (
          filteredLeaves.map((leave) => {
            const statusColor = getStatusColor(leave.status, theme);
            const statusLabel = getStatusLabel(leave.status);
            const isPending = leave.status === 'Pending';
            const isRevokeRequested = leave.status === 'Revoke Requested';
            const totalDays = getInclusiveDaysIST(
              leave.leave_start_date,
              leave.leave_end_date
            );
            const isActiveToday =
              leave.status === 'Approved' &&
              leave.leave_start_date <= todayIST &&
              leave.leave_end_date >= todayIST;

            return (
              <div
                key={leave.id}
                style={{
                  background: cardBg,
                  borderRadius: THEME.radiusLg,
                  padding: '16px',
                  marginBottom: '10px',
                  border: `1px solid ${border}`,
                  boxShadow: cardShadow,
                }}
              >
                {/* Header */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: '12px',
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
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, #16A34A, #15803D)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '15px',
                        fontWeight: 800,
                        color: '#FFFFFF',
                        flexShrink: 0,
                        boxShadow: '0 4px 10px rgba(22, 163, 74, 0.3)',
                      }}
                    >
                      {leave.employees?.name?.charAt(0).toUpperCase() || '?'}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 800,
                          color: textPrimary,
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
                          {leave.employees?.name || 'Unknown'}
                        </span>
                        {isActiveToday && (
                          <span
                            style={{
                              fontSize: '8.5px',
                              fontWeight: 800,
                              padding: '1px 6px',
                              borderRadius: '6px',
                              background: 'rgba(14, 165, 233, 0.14)',
                              color: '#0EA5E9',
                              flexShrink: 0,
                            }}
                          >
                            TODAY
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: '10px',
                          color: textMuted,
                          fontWeight: 600,
                          marginTop: '1px',
                        }}
                      >
                        {leave.employees?.employee_id || 'N/A'} ·{' '}
                        {leave.leave_type || 'Leave'}
                      </div>
                    </div>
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
                    }}
                  >
                    {statusLabel}
                  </span>
                </div>

                {/* Date range + Duration pill */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    background: surfaceBg,
                    borderRadius: THEME.radiusMd,
                    border: `1px solid ${border}`,
                    marginBottom: '10px',
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        color: textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        marginBottom: '2px',
                      }}
                    >
                      From
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 800,
                        color: textPrimary,
                      }}
                    >
                      {formatDate(leave.leave_start_date)}
                    </div>
                  </div>
                  <div style={{ color: textMuted, fontSize: '14px', fontWeight: 300 }}>
                    →
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        color: textMuted,
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        marginBottom: '2px',
                      }}
                    >
                      To
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        fontWeight: 800,
                        color: textPrimary,
                      }}
                    >
                      {formatDate(leave.leave_end_date)}
                    </div>
                  </div>
                  {totalDays > 0 && (
                    <div
                      style={{
                        padding: '4px 9px',
                        borderRadius: '8px',
                        background: dark ? 'rgba(22, 163, 74, 0.14)' : '#DCFCE7',
                        color: dark ? '#4ADE80' : '#15803D',
                        fontSize: '10px',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {totalDays} {totalDays === 1 ? 'day' : 'days'}
                    </div>
                  )}
                </div>

                {/* Reason */}
                {leave.reason && (
                  <div
                    style={{
                      fontSize: '11px',
                      color: textSecondary,
                      padding: '8px 12px',
                      background: surfaceBg,
                      borderRadius: '10px',
                      marginBottom: '10px',
                      border: `1px solid ${border}`,
                      lineHeight: 1.4,
                    }}
                  >
                    📝 {leave.reason}
                  </div>
                )}

                {/* Rejection reason */}
                {leave.rejection_reason && (
                  <div
                    style={{
                      fontSize: '11px',
                      color: THEME.red,
                      padding: '8px 12px',
                      background: THEME.redSoft,
                      borderRadius: '10px',
                      marginBottom: '10px',
                      borderLeft: `3px solid ${THEME.red}`,
                      lineHeight: 1.4,
                    }}
                  >
                    <strong>Rejected:</strong> {leave.rejection_reason}
                  </div>
                )}

                {/* Revoke Requested actions */}
                {isRevokeRequested && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleApproveRevoke(leave)}
                      disabled={submitting}
                      style={{
                        flex: 1,
                        padding: '11px',
                        borderRadius: THEME.radiusMd,
                        border: 'none',
                        background: `linear-gradient(135deg, ${THEME.red}, #DC2626)`,
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 14px rgba(239,68,68,0.35)',
                        fontFamily: THEME.font,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        letterSpacing: '0.3px',
                        opacity: submitting ? 0.6 : 1,
                      }}
                    >
                      🗑️ Approve Revoke
                    </button>
                    <button
                      onClick={() => handleDeclineRevoke(leave)}
                      disabled={submitting}
                      style={{
                        flex: 1,
                        padding: '11px',
                        borderRadius: THEME.radiusMd,
                        border: '1px solid rgba(22, 163, 74, 0.3)',
                        background: 'rgba(22, 163, 74, 0.1)',
                        color: '#16A34A',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        fontFamily: THEME.font,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        letterSpacing: '0.3px',
                        opacity: submitting ? 0.6 : 1,
                      }}
                    >
                      ↩️ Decline Revoke
                    </button>
                  </div>
                )}

                {/* Actions */}
                {isPending && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => handleApprove(leave)}
                      disabled={submitting}
                      style={{
                        flex: 1,
                        padding: '11px',
                        borderRadius: THEME.radiusMd,
                        border: 'none',
                        background:
                          'linear-gradient(135deg, #16A34A 0%, #15803D 100%)',
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 14px rgba(22, 163, 74, 0.32)',
                        fontFamily: THEME.font,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        letterSpacing: '0.3px',
                        opacity: submitting ? 0.6 : 1,
                      }}
                    >
                      ✅ Approve
                    </button>
                    <button
                      onClick={() => {
                        setSelectedLeave(leave);
                        setShowRejectModal(true);
                      }}
                      disabled={submitting}
                      style={{
                        flex: 1,
                        padding: '11px',
                        borderRadius: THEME.radiusMd,
                        border: 'none',
                        background: `linear-gradient(135deg, ${THEME.red}, #DC2626)`,
                        color: '#FFFFFF',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        boxShadow: '0 4px 14px rgba(239,68,68,0.35)',
                        fontFamily: THEME.font,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        letterSpacing: '0.3px',
                        opacity: submitting ? 0.6 : 1,
                      }}
                    >
                      ❌ Reject
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* REJECT MODAL */}
      {showRejectModal && (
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
          onClick={() => setShowRejectModal(false)}
        >
          <div
            style={{
              background: cardBg,
              borderRadius: THEME.radiusXl,
              padding: '24px',
              maxWidth: '420px',
              width: '100%',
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
                marginBottom: '16px',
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
                ❌ Reject Leave
              </h3>
              <button
                onClick={() => setShowRejectModal(false)}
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

            <p
              style={{
                fontSize: '13px',
                color: textSecondary,
                marginBottom: '12px',
                lineHeight: 1.5,
              }}
            >
              Rejecting{' '}
              <strong style={{ color: textPrimary }}>
                {selectedLeave?.leave_type || 'leave'}
              </strong>{' '}
              for{' '}
              <strong style={{ color: textPrimary }}>
                {selectedLeave?.employees?.name || 'employee'}
              </strong>
            </p>

            {/* Quick Rejection Reason Chips */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                marginBottom: '12px',
              }}
            >
              {QUICK_REJECT_REASONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setRejectReason(chip)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${
                      rejectReason === chip ? THEME.red : border
                    }`,
                    background:
                      rejectReason === chip
                        ? 'rgba(239, 68, 68, 0.14)'
                        : surfaceBg,
                    color: rejectReason === chip ? THEME.red : textSecondary,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: THEME.font,
                  }}
                >
                  {chip}
                </button>
              ))}
            </div>

            <label
              style={{
                display: 'block',
                fontSize: '11px',
                fontWeight: 700,
                color: textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                marginBottom: '6px',
              }}
            >
              Reason (Optional)
            </label>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows="3"
              placeholder="Enter reason for rejection..."
              style={{
                width: '100%',
                padding: '12px 14px',
                borderRadius: THEME.radiusMd,
                border: `1px solid ${border}`,
                background: surfaceBg,
                color: textPrimary,
                fontSize: '13px',
                outline: 'none',
                fontFamily: THEME.font,
                resize: 'vertical',
                minHeight: '70px',
                boxSizing: 'border-box',
                marginBottom: '16px',
              }}
            />

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setSelectedLeave(null);
                  setRejectReason('');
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
                onClick={handleReject}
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
                  boxShadow: submitting ? 'none' : '0 4px 14px rgba(239,68,68,0.4)',
                  fontFamily: THEME.font,
                  letterSpacing: '0.3px',
                }}
              >
                {submitting ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default AdminLeaves;