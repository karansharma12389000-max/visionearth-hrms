// src/components/SalarySlipPDF.jsx
import React from 'react';

const fmt = (num) => Number(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const SalarySlipPDF = React.forwardRef(({ data }, ref) => {
  if (!data) return null;

  const annualCTC = Number(data.monthly_ctc || 0) * 12;
  const showNetPayable = Number(data.net_salary || 0);
  const totalDed = Number(data.tot_dedn || 0);

  // Base styles for perfect alignment and grid locking
  const tableStyle = { 
    width: '100%', 
    borderCollapse: 'collapse', 
    tableLayout: 'fixed', 
    border: '2px solid #000' 
  };
  
  const cellStyle = { 
    border: '1px solid #000', 
    padding: '8px 10px', 
    fontSize: '13px', 
    color: '#000', 
    verticalAlign: 'middle' 
  };
  
  const labelStyle = { 
    ...cellStyle, 
    fontWeight: 'bold' 
  };

  const rightAlignStyle = {
    ...cellStyle,
    textAlign: 'right',
    fontWeight: '600'
  };

  return (
    <div ref={ref} style={{ width: '800px', backgroundColor: '#fff', padding: '20px', fontFamily: 'Arial, sans-serif' }}>
      
      {/* HEADER SECTION */}
      <table style={{ ...tableStyle, marginBottom: 0 }}>
        <tbody>
          <tr>
            <td style={{ width: '30%', borderRight: '1px solid #000', textAlign: 'center', padding: '10px' }}>
              <img src="/vision-earth-logo.png" alt="VEC" style={{ width: '180px', objectFit: 'contain' }} />
              <div style={{ color: '#10B981', fontStyle: 'italic', fontWeight: 'bold', fontSize: '14px', marginTop: '5px' }}>
                towards a green tomorrow
              </div>
            </td>
            <td style={{ padding: '10px', verticalAlign: 'top' }}>
              <div style={{ fontSize: '18px', fontWeight: '900', marginBottom: '6px', color: '#000' }}>Vision Earthcare Technologies Pvt Ltd</div>
              <div style={{ fontSize: '13px', fontWeight: 'bold', marginBottom: '4px', color: '#000' }}>Flat No. 1, C Wing , Raheja Nest, Chandivali Rd Chandivali, Near</div>
              <div style={{ fontSize: '13px', fontWeight: 'bold', marginBottom: '4px', color: '#000' }}>BKC Garden Mumbai 40007</div>
              <div style={{ fontSize: '14px', fontWeight: 'bold', color: '#333' }}>hr@visionearthcare.com</div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* EMPLOYEE INFO SECTION */}
      <table style={{ ...tableStyle, borderTop: 'none' }}>
        <colgroup>
          <col style={{ width: '15%' }} />
          <col style={{ width: '35%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '35%' }} />
        </colgroup>
        <tbody>
          <tr>
            <td style={labelStyle}>Employee</td>
            <td style={cellStyle}>{data.employee}</td>
            <td style={labelStyle}>UAN</td>
            <td style={cellStyle}>{data.uan || '-'}</td>
          </tr>
          <tr>
            <td style={labelStyle}>DOJ</td>
            <td style={cellStyle}>{data.doj || '-'}</td>
            <td style={labelStyle}>Salary Month</td>
            <td style={cellStyle}>{data.year}{String(data.month).padStart(2, '0')}</td>
          </tr>
        </tbody>
      </table>

      {/* MAIN DATA SECTION */}
      <table style={{ ...tableStyle, borderTop: 'none' }}>
        <colgroup>
          <col style={{ width: '35%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '35%' }} />
          <col style={{ width: '15%' }} />
        </colgroup>
        <tbody>
          {/* Headers Row */}
          <tr>
            <td style={labelStyle}>Earnings</td>
            <td style={{ ...labelStyle, textAlign: 'right' }}>Amt.(Rs)</td>
            <td style={labelStyle}>Attendance</td>
            <td style={cellStyle}></td>
          </tr>
          
          {/* Row 1 */}
          <tr>
            <td style={cellStyle}>CTC Salary Monthly</td>
            <td style={rightAlignStyle}>{fmt(data.monthly_ctc)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>Working Days in Month</td>
            <td style={rightAlignStyle}>{data.working_days || 26}</td>
          </tr>
          
          {/* Row 2 */}
          <tr>
            <td style={cellStyle}>CTC Salary Annual</td>
            <td style={rightAlignStyle}>{fmt(annualCTC)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>Calendar Day in Month</td>
            <td style={rightAlignStyle}>{data.calendar_days || 31}</td>
          </tr>
          
          {/* Row 3 - Gross Salary Monthly (Deductions removed from this row) */}
          <tr>
            <td style={cellStyle}>Gross Salary Monthly</td>
            <td style={rightAlignStyle}>{fmt(data.gross_salary)}</td>
            <td style={cellStyle}></td>
            <td style={cellStyle}></td>
          </tr>
          
          {/* Row 4 - Monthly Salary Breakup + Deductions on the SAME ROW */}
          <tr>
            <td colSpan={2} style={{ ...cellStyle, textAlign: 'center', fontWeight: 'bold' }}>Monthly Salary Breakup</td>
            <td style={{ ...cellStyle, textAlign: 'center', fontWeight: 'bold' }}>Deductions</td>
            <td style={{ ...cellStyle, textAlign: 'center', fontWeight: 'bold' }}>Amt (Rs)</td>
          </tr>
          
          {/* Data Rows */}
          <tr>
            <td style={cellStyle}>Monthly CTC</td>
            <td style={rightAlignStyle}>{fmt(data.monthly_ctc)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>Monthly VEC ESIC</td>
            <td style={rightAlignStyle}>{fmt(data.monthly_vec_esic)}</td>
          </tr>
          
          <tr>
            <td style={cellStyle}>Gross Salary</td>
            <td style={rightAlignStyle}>{fmt(data.gross_salary)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>Monthly ESIC Employee</td>
            <td style={rightAlignStyle}>{fmt(data.monthly_esic_employee)}</td>
          </tr>
          
          <tr>
            <td style={cellStyle}>Basic Salary</td>
            <td style={rightAlignStyle}>{fmt(data.basic_salary)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>VEC PF Contribution + 1.00% Govt</td>
            <td style={rightAlignStyle}>{fmt(data.vec_pf_govt)}</td>
          </tr>
          
          <tr>
            <td style={cellStyle}>H.R.A</td>
            <td style={rightAlignStyle}>{fmt(data.hra)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>Monthly EmployeePF Contribution</td>
            <td style={rightAlignStyle}>{fmt(data.monthly_employee_pf)}</td>
          </tr>
          
          <tr>
            <td style={cellStyle}>Uniform Allowance</td>
            <td style={rightAlignStyle}>{fmt(data.uniform_allowance)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>TDS</td>
            <td style={rightAlignStyle}>{fmt(data.tds)}</td>
          </tr>
          
          <tr>
            <td style={cellStyle}>Medical Allowance</td>
            <td style={rightAlignStyle}>{fmt(data.medical_allowance)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold' }}>Professional Tax</td>
            <td style={rightAlignStyle}>{fmt(data.professional_tax)}</td>
          </tr>
          
          <tr>
            <td style={cellStyle}>Conveyance Allowance</td>
            <td style={rightAlignStyle}>{fmt(data.conveyance_allowance)}</td>
            <td style={cellStyle}></td>
            <td style={cellStyle}></td>
          </tr>
          
          <tr>
            <td style={cellStyle}>Oth. Allowance</td>
            <td style={rightAlignStyle}>{fmt(data.oth_allowance)}</td>
            <td style={cellStyle}></td>
            <td style={cellStyle}></td>
          </tr>
          
          {/* Totals Row */}
          <tr>
            <td style={{ ...cellStyle, fontWeight: 'bold', backgroundColor: '#f0f0f0' }}>CTC Salary</td>
            <td style={{ ...rightAlignStyle, fontWeight: 'bold', backgroundColor: '#f0f0f0' }}>{fmt(data.monthly_ctc)}</td>
            <td style={{ ...cellStyle, fontWeight: 'bold', backgroundColor: '#f0f0f0' }}>Total Deductions</td>
            <td style={{ ...rightAlignStyle, fontWeight: 'bold', backgroundColor: '#f0f0f0' }}>{fmt(totalDed)}</td>
          </tr>
          
          {/* Net Payable Row */}
          <tr>
            <td style={{ ...cellStyle, fontWeight: 'bold', fontSize: '15px' }}>Net Payable</td>
            <td style={{ ...rightAlignStyle, fontWeight: '900', fontSize: '15px' }}>{fmt(showNetPayable)}</td>
            <td style={{ ...cellStyle, fontSize: '11px', fontWeight: 'bold' }}>TDS Deductions credited to PAN</td>
            <td style={cellStyle}></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
});