// src/pages/admin/Dashboard.jsx
//
// Vision Earth HRMS — Executive Admin Dashboard
//
// ✅ VEC Logo-Harmonized Botanical Ivory & Forest-Emerald Hero Header
// ✅ Harmonized Dark Slate/Navy theme (#0F172A / #1E293B)
// ✅ 100% of existing Supabase queries, stats, focus refresh, and routes preserved untouched
// ✅ Compact, proportionate 3-in-a-row Admin Tool cards (36x36px pastel icon tiles, tight 108px height & uniform alignment)

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../services/supabase';
import BottomNavigation from '../../components/BottomNavigation';
import { THEME, isDark } from '../../utils/designTokens';

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const { theme, toggleDark } = useTheme();
  const { user } = useAuth();
  const dark = isDark(theme);

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalEmployees: 0,
    todayPresent: 0,
    todayAbsent: 0,
    pendingLeaves: 0,
  });

  // Quick search & category filter for easy admin tool access
  const [toolSearch, setToolSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');

  // Harmonized Slate/Navy Dark Theme Colors
  const pageBg = dark ? '#0F172A' : '#F3F6F5';
  const cardBg = dark ? '#1E293B' : '#FFFFFF';
  const textPrimary = dark ? '#F8FAFC' : '#0F172A';
  const textSecondary = dark ? '#CBD5E1' : '#475569';
  const textMuted = dark ? '#94A3B8' : '#64748B';
  const border = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)';
  const cardShadow = dark
    ? '0 8px 24px rgba(2, 6, 23, 0.45)'
    : '0 4px 20px rgba(15, 23, 42, 0.04)';

  // ============================================
  // ADMIN TOOLS — Compact Soft-Tinted Pastel Tiles + 3D Icons
  // ============================================
  const adminTools = [
    {
      icon: '✏️',
      label: 'Attendance Editor',
      desc: 'Edit or delete attendance records',
      path: '/admin/attendance-editor',
      color: '#0EA5E9',
      category: 'attendance',
    },
    {
      icon: '👥',
      label: 'Employee Details',
      desc: 'View and manage employee details',
      path: '/admin/employees',
      color: '#8B5CF6',
      category: 'team',
    },
    {
      icon: '📋',
      label: 'Leave Approval',
      desc: 'Approve and manage leave requests',
      path: '/admin/leaves',
      color: '#FB923C',
      category: 'team',
      badge: stats.pendingLeaves > 0 ? `${stats.pendingLeaves}` : null,
    },
    {
      icon: '📊',
      label: 'Attendance Report',
      desc: 'Track and manage attendance records',
      path: '/admin/attendance-report',
      color: '#10B981',
      category: 'attendance',
    },
    {
      icon: '📄',
      label: 'Attendance History',
      desc: 'View past attendance records',
      path: '/admin/attendance-history',
      color: '#A855F7',
      category: 'attendance',
    },
    {
      icon: '📍',
      label: 'Check-In/Out History',
      desc: 'Manage check-in & check-out logs',
      path: '/admin/checkin-history',
      color: '#EC4899',
      category: 'attendance',
    },
    {
      icon: '🗺️',
      label: 'Timeline Calendar',
      desc: 'View employee activity timeline',
      path: '/admin/timeline',
      color: '#3B82F6',
      category: 'attendance',
    },
    {
      icon: '⚠️',
      label: 'Forgot Tracker',
      desc: 'Track missed check-out shifts',
      path: '/admin/forgot-tracker',
      color: '#F59E0B',
      category: 'attendance',
    },
    {
      icon: '💰',
      label: 'Salary Calculator',
      desc: 'Manage salary details and payroll',
      path: '/admin/salary-calculator',
      color: '#10B981',
      category: 'payroll',
    },
    {
      icon: '🎉',
      label: 'Holiday',
      desc: 'View and manage holiday calendar',
      path: '/admin/holidays',
      color: '#A855F7',
      category: 'payroll',
    },
    {
      icon: '📁',
      label: 'Project Code Editor',
      desc: 'Manage projects and codes',
      path: '/admin/projects',
      color: '#3B82F6',
      category: 'payroll',
    },
    {
      icon: '📥',
      label: 'Auto Excel Import',
      desc: 'Upload CSV/Excel to import data',
      path: '/admin/excel-import',
      color: '#06B6D4',
      category: 'payroll',
    },
  ];

  const categories = [
    { key: 'all', label: 'All (12)' },
    { key: 'attendance', label: 'Attendance' },
    { key: 'team', label: 'Team & Leave' },
    { key: 'payroll', label: 'Payroll & Setup' },
  ];

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    return adminTools.filter((t) => {
      if (activeCategory !== 'all' && t.category !== activeCategory) return false;
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolSearch, activeCategory, stats.pendingLeaves]);

  // ============================================
  // FETCH DATA
  // ============================================
  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const today = new Date().toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kolkata',
      });

      const [empRes, attRes, leaveRes] = await Promise.all([
        supabase
          .from('employees')
          .select('*', { count: 'exact', head: true }),

        supabase
          .from('attendance')
          .select('status')
          .eq('attendance_date', today),

        supabase
          .from('leave_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'Pending'),
      ]);

      if (empRes.error) console.warn('emp fetch:', empRes.error.message);
      if (attRes.error) console.warn('att fetch:', attRes.error.message);
      if (leaveRes.error) console.warn('leave fetch:', leaveRes.error.message);

      const totalEmployees = empRes.count || 0;
      const todayAttendance = attRes.data || [];
      const todayPresent = todayAttendance.filter(
        (a) => a.status === 'P' || a.status === 'Present'
      ).length;
      const todayAbsent = todayAttendance.filter(
        (a) => a.status === 'A' || a.status === 'Absent'
      ).length;
      const pendingLeaves = leaveRes.count || 0;

      setStats({
        totalEmployees,
        todayPresent,
        todayAbsent,
        pendingLeaves,
      });
    } catch (error) {
      console.error('Error fetching admin dashboard:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Refresh stats when tab regains focus
  useEffect(() => {
    const onFocus = () => fetchDashboardData();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const todayDate = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  const firstName = (user?.name || 'Admin').split(' ')[0] || user?.name;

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
              marginBottom: '18px',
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
                  alt="Vision Earth Care"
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
                  ADMIN CONTROL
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
                  VISION EARTH CARE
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

          {/* Greeting + Date & Role Pill */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: '10px',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '12px',
                  color: dark ? '#86EFAC' : '#15803D',
                  fontWeight: 600,
                  marginBottom: '2px',
                }}
              >
                Welcome back,
              </div>
              <div
                style={{
                  fontSize: '25px',
                  fontWeight: 800,
                  color: dark ? '#FFFFFF' : '#0F172A',
                  lineHeight: 1.1,
                  letterSpacing: '-0.4px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                }}
              >
                {firstName}
                <span style={{ fontSize: '20px' }}>👋</span>
              </div>
            </div>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                background: dark ? 'rgba(15, 23, 42, 0.55)' : '#FFFFFF',
                borderRadius: '999px',
                border: dark
                  ? '1px solid rgba(74, 222, 128, 0.25)'
                  : '1px solid #BBF7D0',
                boxShadow: dark ? 'none' : '0 2px 8px rgba(22, 101, 52, 0.06)',
                flexShrink: 0,
              }}
            >
              <span style={{ fontSize: '11px' }}>📅</span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: dark ? '#DCFCE7' : '#14532D',
                  letterSpacing: '0.2px',
                }}
              >
                {todayDate} · {user?.role || 'Admin'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================
          INTERACTIVE 2x2 LIVE STATS MATRIX
         ============================================ */}
      <div style={{ padding: '0 16px 18px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '10px',
          }}
        >
          {[
            {
              value: stats.totalEmployees,
              label: 'Total Employees',
              sub: 'View directory →',
              color: '#0D9488',
              path: '/admin/employees',
            },
            {
              value: stats.todayPresent,
              label: 'Present Today',
              sub: 'Open report →',
              color: '#16A34A',
              path: '/admin/attendance-report',
            },
            {
              value: stats.todayAbsent,
              label: 'Absent Today',
              sub: 'Check status →',
              color: '#EF4444',
              path: '/admin/attendance-report',
            },
            {
              value: stats.pendingLeaves,
              label: 'Pending Leaves',
              sub: 'Review requests →',
              color: '#F59E0B',
              path: '/admin/leaves',
            },
          ].map((stat, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => navigate(stat.path)}
              style={{
                background: cardBg,
                borderRadius: '18px',
                padding: '15px 14px 13px',
                textAlign: 'left',
                border: `1px solid ${border}`,
                boxShadow: cardShadow,
                cursor: 'pointer',
                fontFamily: THEME.font,
                transition: 'transform 0.16s ease, border-color 0.16s ease',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.borderColor = stat.color + '55';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.borderColor = border;
              }}
            >
              <div
                style={{
                  width: '26px',
                  height: '3.5px',
                  borderRadius: '999px',
                  background: stat.color,
                  marginBottom: '10px',
                }}
              />
              <div
                style={{
                  fontSize: '28px',
                  fontWeight: 900,
                  color: textPrimary,
                  lineHeight: 1,
                  marginBottom: '6px',
                  letterSpacing: '-1px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {stat.value}
              </div>
              <div
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: stat.color,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                {stat.label}
              </div>
              <div
                style={{
                  fontSize: '10px',
                  fontWeight: 600,
                  color: textMuted,
                  marginTop: '4px',
                }}
              >
                {stat.sub}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ============================================
          ADMIN TOOLS SECTION (Compact Proportionate 3-Col Grid)
         ============================================ */}
      <div style={{ padding: '0 16px 16px' }}>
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
              fontSize: '14px',
              fontWeight: 800,
              color: textPrimary,
              letterSpacing: '0.3px',
              textTransform: 'uppercase',
              margin: 0,
            }}
          >
            Admin Tools
          </h3>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 700,
              color: dark ? '#4ADE80' : '#15803D',
              background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
              padding: '3px 10px',
              borderRadius: '999px',
            }}
          >
            {filteredTools.length} of {adminTools.length}
          </span>
        </div>

        {/* Instant Tool Search Bar */}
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
            value={toolSearch}
            onChange={(e) => setToolSearch(e.target.value)}
            placeholder="Search tools (e.g. Salary, Editor, Leave, Excel)..."
            style={{
              width: '100%',
              padding: '11px 36px 11px 36px',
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
          {toolSearch && (
            <button
              type="button"
              onClick={() => setToolSearch('')}
              aria-label="Clear search"
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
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

        {/* Category Filter Pills */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            paddingBottom: '10px',
            marginBottom: '4px',
          }}
        >
          {categories.map((cat) => {
            const active = activeCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setActiveCategory(cat.key)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  border: `1px solid ${active ? '#16A34A' : border}`,
                  background: active
                    ? 'linear-gradient(135deg, #16A34A 0%, #15803D 100%)'
                    : cardBg,
                  color: active ? '#FFFFFF' : textSecondary,
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: THEME.font,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* 3-Column Tool Cards — Compact & Proportionate */}
        {filteredTools.length === 0 ? (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              background: cardBg,
              borderRadius: '18px',
              border: `1px solid ${border}`,
              color: textMuted,
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            No matching admin tool found
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
              alignItems: 'stretch',
            }}
          >
            {filteredTools.map((tool) => (
              <button
                key={tool.path}
                type="button"
                onClick={() => navigate(tool.path)}
                title={tool.label}
                aria-label={tool.label}
                style={{
                  background: cardBg,
                  border: `1px solid ${border}`,
                  borderRadius: '16px',
                  padding: '10px 9px 9px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: THEME.font,
                  transition:
                    'transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease',
                  boxShadow: cardShadow,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '7px',
                  minHeight: '108px',
                  minWidth: 0,
                  width: '100%',
                  position: 'relative',
                  overflow: 'hidden',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = dark
                    ? `0 10px 22px rgba(2, 6, 23, 0.55), 0 0 0 1px ${tool.color}50`
                    : `0 10px 22px ${tool.color}18, 0 0 0 1px ${tool.color}50`;
                  e.currentTarget.style.borderColor = tool.color + '55';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = cardShadow;
                  e.currentTarget.style.borderColor = border;
                }}
              >
                {/* Top Row: Compact 36x36 Pastel Icon Tile + Right Chevron / Badge */}
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                  }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '11px',
                      background: dark
                        ? `linear-gradient(180deg, ${tool.color}24 0%, ${tool.color}14 100%)`
                        : `linear-gradient(180deg, ${tool.color}1C 0%, ${tool.color}0E 100%)`,
                      border: `1px solid ${tool.color}30`,
                      boxShadow: dark
                        ? 'inset 0 1px 0 rgba(255,255,255,0.06)'
                        : 'inset 0 1px 0 rgba(255,255,255,0.8)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '18px',
                      flexShrink: 0,
                      position: 'relative',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: '48%',
                        background: dark
                          ? 'linear-gradient(180deg, rgba(255,255,255,0.05), transparent)'
                          : 'linear-gradient(180deg, rgba(255,255,255,0.55), transparent)',
                        pointerEvents: 'none',
                      }}
                    />
                    <span
                      style={{
                        lineHeight: 1,
                        position: 'relative',
                        zIndex: 1,
                        filter: dark
                          ? 'drop-shadow(0 1px 1px rgba(0,0,0,0.4))'
                          : 'drop-shadow(0 1px 1px rgba(0,0,0,0.07))',
                      }}
                    >
                      {tool.icon}
                    </span>
                  </div>

                  {tool.badge ? (
                    <span
                      style={{
                        minWidth: '17px',
                        height: '17px',
                        padding: '0 4px',
                        borderRadius: '999px',
                        background: '#EF4444',
                        color: '#FFFFFF',
                        fontSize: '9px',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 2px 6px rgba(239, 68, 68, 0.4)',
                      }}
                    >
                      {tool.badge}
                    </span>
                  ) : (
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 700,
                        color: tool.color,
                        opacity: 0.85,
                        lineHeight: 1,
                      }}
                    >
                      ›
                    </span>
                  )}
                </div>

                {/* Bottom Row: Left-Aligned Title & 2-Line Description */}
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '11px',
                      fontWeight: 800,
                      color: textPrimary,
                      lineHeight: 1.2,
                      letterSpacing: '-0.1px',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {tool.label}
                  </div>
                  <div
                    style={{
                      fontSize: '8.5px',
                      fontWeight: 500,
                      color: textMuted,
                      lineHeight: 1.28,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {tool.desc}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ============================================
          MINIMALIST FOOTER NOTE
         ============================================ */}
      <div style={{ padding: '0 16px 16px' }}>
        <div
          style={{
            padding: '14px 16px',
            background: cardBg,
            borderRadius: '18px',
            border: `1px solid ${border}`,
            boxShadow: cardShadow,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              background: dark ? 'rgba(22, 163, 74, 0.16)' : '#DCFCE7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '16px',
              flexShrink: 0,
            }}
          >
            🌿
          </div>
          <span
            style={{
              fontSize: '12px',
              fontStyle: 'italic',
              color: textSecondary,
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            "Smart Attendance for a Better Tomorrow"
          </span>
        </div>
      </div>

      <BottomNavigation theme={theme} />
    </div>
  );
};

export default AdminDashboard;