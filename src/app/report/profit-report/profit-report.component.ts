import { Component } from '@angular/core';
import { FormBuilder, FormControl, FormGroup } from '@angular/forms';
import { finalize } from 'rxjs';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ProductService } from '../../Services/product.service';
import { NotificationService } from '../../Services/notification.service';
import { ProfitMarginGridResponse } from '../../Model/report';
import { ReportService } from '../../Services/report.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-profit-report',
  templateUrl: './profit-report.component.html',
  styleUrl: './profit-report.component.css'
})
export class ProfitReportComponent {
  profitSearchForm!: FormGroup;
  profitReportList: ProfitMarginGridResponse[] = [];

  pageNo: number = 1;
  pageSize: number = 31;
  totalItems: number = 0;

  isSearching: boolean = false;
  isExportingPdf: boolean = false;
  activePreset: 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM' = 'TODAY';

  constructor(
    private formBuilder: FormBuilder,
    private productService: ReportService,
    private notificationService: NotificationService,
    private router: Router
  ) { }

  ngOnInit(): void {
    const todayStr = this.toLocalDateString(new Date());

    this.profitSearchForm = this.formBuilder.group({
      fromDate: new FormControl(todayStr),
      toDate: new FormControl(todayStr)
    });

    // Auto-load today's profit immediately on open
    this.searchProfit(1);
  }

  private toLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  applyDatePreset(preset: 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'ALL'): void {
    this.activePreset = preset;

    if (preset === 'ALL') {
      this.profitSearchForm.patchValue({ fromDate: '', toDate: '' });
      this.searchProfit(1);
      return;
    }

    const now = new Date();
    let from = new Date(now);
    let to = new Date(now);

    if (preset === 'YESTERDAY') {
      from.setDate(now.getDate() - 1);
      to.setDate(now.getDate() - 1);
    } else if (preset === 'WEEK') {
      const dayOfWeek = now.getDay();
      const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      from.setDate(now.getDate() - diffToMonday);
    } else if (preset === 'MONTH') {
      from = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    this.profitSearchForm.patchValue({
      fromDate: this.toLocalDateString(from),
      toDate: this.toLocalDateString(to)
    });

    this.searchProfit(1);
  }

  onManualDateChange(): void {
    this.activePreset = 'CUSTOM';
  }

  resetFilters(): void {
    const todayStr = this.toLocalDateString(new Date());
    this.activePreset = 'TODAY';
    this.profitSearchForm.reset({
      fromDate: todayStr,
      toDate: todayStr
    });
    this.searchProfit(1);
  }

  searchProfit(pageNo: number): void {
    const { fromDate, toDate } = this.profitSearchForm.value;
    this.isSearching = true;

    this.productService
      .searchProfitMargin(pageNo, this.pageSize, fromDate, toDate)
      .pipe(finalize(() => (this.isSearching = false)))
      .subscribe({
        next: (data: ProfitMarginGridResponse[]) => {
          this.profitReportList = data || [];
          this.totalItems = this.profitReportList.length > 0 ? this.profitReportList[0].totalItems : 0;
          this.pageNo = pageNo;
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
        }
      });
  }

  getNextPage(pageNo: number): void {
    this.searchProfit(pageNo);
  }

  // =========================================================
  // KPI & FOOTER AGGREGATIONS (Current Page)
  // =========================================================
  get pageTotalBills(): number {
    return this.profitReportList.reduce((sum, x) => sum + (Number(x.totalBill) || 0), 0);
  }

  get pageTotalSales(): number {
    return this.profitReportList.reduce((sum, x) => sum + (Number(x.totalPrice) || 0), 0);
  }

  get pageTotalProfit(): number {
    return this.profitReportList.reduce((sum, x) => sum + (Number(x.profit) || 0), 0);
  }

  get pageMarginPercent(): number {
    if (this.pageTotalSales <= 0) return 0;
    return (this.pageTotalProfit / this.pageTotalSales) * 100;
  }

  getRowMarginPercent(item: ProfitMarginGridResponse): number {
    const sales = Number(item.totalPrice) || 0;
    if (sales <= 0) return 0;
    return ((Number(item.profit) || 0) / sales) * 100;
  }

  // =========================================================
  // A4 PRINT & PDF EXPORT
  // =========================================================
  private buildReportHtml(): string {
    const { fromDate, toDate } = this.profitSearchForm.value;

    const fmtNum = (n: any) =>
      (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtDate = (d: any) => {
      if (!d) return '';
      const dt = new Date(d);
      return isNaN(dt.getTime())
        ? String(d)
        : `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
    };

    const periodLabel =
      fromDate && toDate
        ? `${fmtDate(fromDate)} to ${fmtDate(toDate)}`
        : fromDate
          ? `From ${fmtDate(fromDate)}`
          : toDate
            ? `Up to ${fmtDate(toDate)}`
            : 'All Dates';

    const rowsHtml = this.profitReportList.map((r, idx) => {
      const margin = this.getRowMarginPercent(r);
      const profitClass = (Number(r.profit) || 0) >= 0 ? 'profit-pos' : 'profit-neg';

      return `
        <tr>
          <td class="tc muted">${r.srNo || (this.pageNo - 1) * this.pageSize + idx + 1}</td>
          <td class="tc bold">${fmtDate(r.issueDate)}</td>
          <td class="tc">${r.totalBill ?? 0}</td>
          <td class="tr">${fmtNum(r.totalPrice)}</td>
          <td class="tr bold ${profitClass}">${fmtNum(r.profit)}</td>
          <td class="tc bold ${profitClass}">${margin.toFixed(1)}%</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="report-sheet">
        <div class="header">
          <div>
            <h1 class="title">S.A TRADERS</h1>
            <p class="subtitle">WHOLESALER OF HERBAL MEDICINE</p>
          </div>
          <div class="meta">
            <div class="badge">PROFIT MARGIN REPORT</div>
            <div><b>Period:</b> ${periodLabel}</div>
            <div><b>Printed On:</b> ${fmtDate(new Date())}</div>
          </div>
        </div>
        <div class="divider"></div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-lbl">TOTAL DAYS</div>
            <div class="kpi-val">${this.totalItems}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">TOTAL BILLS</div>
            <div class="kpi-val">${this.pageTotalBills}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-lbl">TOTAL SALES (PKR)</div>
            <div class="kpi-val">${fmtNum(this.pageTotalSales)}</div>
          </div>
          <div class="kpi-card kpi-highlight">
            <div class="kpi-lbl">NET PROFIT (${this.pageMarginPercent.toFixed(1)}%)</div>
            <div class="kpi-val">${fmtNum(this.pageTotalProfit)}</div>
          </div>
        </div>

        <table class="items-table">
          <thead>
            <tr>
              <th class="tc" style="width:45px">Sr #</th>
              <th class="tc">Issue Date</th>
              <th class="tc">Total Bills</th>
              <th class="tr">Total Price (PKR)</th>
              <th class="tr">Profit (PKR)</th>
              <th class="tc">Margin %</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr class="sum-row">
              <td colspan="2" class="tr bold">Total:</td>
              <td class="tc bold">${this.pageTotalBills}</td>
              <td class="tr bold">${fmtNum(this.pageTotalSales)}</td>
              <td class="tr bold">${fmtNum(this.pageTotalProfit)}</td>
              <td class="tc bold">${this.pageMarginPercent.toFixed(1)}%</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  printProfitReport(): void {
    if (this.profitReportList.length === 0) return;

    const existing = document.getElementById('profitPrintIframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'profitPrintIframe';
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    doc.open();
    doc.write(`<!DOCTYPE html><html><head><title></title><style>${this.getReportStyles()}</style></head><body>${this.buildReportHtml()}</body></html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  }

  private getReportStyles(): string {
    return `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }

      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }

      body,
      .report-sheet {
        margin: 0;
        padding: 0;
        font-family: 'Inter', 'Segoe UI', Roboto, Arial, sans-serif;
        font-size: 12px;
        color: #1e293b;
        background: #ffffff;
      }

      .report-sheet {
        width: 100%;
        padding: 2px;
      }

      /* Header Banner */
      .header {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
        color: #ffffff;
        padding: 16px 20px;
        border-radius: 10px;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .title {
        margin: 0;
        font-size: 20px;
        font-weight: 800;
        letter-spacing: 0.04em;
        color: #ffffff;
      }

      .subtitle {
        margin: 4px 0 0;
        font-size: 10.5px;
        font-weight: 600;
        letter-spacing: 0.08em;
        color: #94a3b8;
      }

      .meta {
        text-align: right;
        font-size: 11px;
        line-height: 1.55;
        color: #e2e8f0;
      }

      .badge {
        display: inline-block;
        background: #f59e0b;
        color: #0f172a;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.06em;
        padding: 4px 10px;
        border-radius: 6px;
        margin-bottom: 6px;
      }

      .divider {
        height: 1px;
        background: #e2e8f0;
        margin: 14px 0;
      }

      /* 4 KPI Cards */
      .kpi-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 10px;
        margin-bottom: 16px;
      }

      .kpi-card {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-left: 4px solid #334155;
        border-radius: 8px;
        padding: 10px 12px;
      }

      .kpi-card:nth-child(2) {
        border-left-color: #f59e0b;
      }

      .kpi-card:nth-child(3) {
        border-left-color: #2563eb;
      }

      .kpi-card.kpi-highlight {
        background: linear-gradient(135deg, #0f172a 0%, #14532d 100%);
        border: none;
        border-left: 4px solid #22c55e;
        color: #ffffff;
      }

      .kpi-lbl {
        font-size: 9.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #64748b;
        margin-bottom: 4px;
      }

      .kpi-highlight .kpi-lbl {
        color: #bbf7d0;
      }

      .kpi-val {
        font-size: 15px;
        font-weight: 800;
        color: #0f172a;
        font-variant-numeric: tabular-nums;
      }

      .kpi-highlight .kpi-val {
        color: #ffffff;
      }

      /* Data Table */
      .items-table {
        width: 100%;
        border-collapse: collapse;
        border: 1px solid #cbd5e1;
        font-variant-numeric: tabular-nums;
      }

      .items-table thead th {
        background: #0f172a;
        color: #ffffff;
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 9px 10px;
        border-bottom: 2px solid #94a3b8;
      }

      .items-table tbody td {
        padding: 8px 10px;
        border-bottom: 1px solid #e2e8f0;
        font-size: 11.5px;
        color: #1e293b;
      }

      .items-table tbody tr:nth-child(even) {
        background-color: #f8fafc;
      }

      .items-table tfoot tr.sum-row td {
        background-color: #f1f5f9;
        border-top: 2px solid #0f172a;
        padding: 9px 10px;
        font-size: 12px;
        color: #0f172a;
      }

      /* Alignment & Status Utilities */
      .tc { text-align: center; }
      .tr { text-align: right; }
      .bold { font-weight: 700; }
      .muted { color: #64748b; }
      .profit-pos { color: #15803d; }
      .profit-neg { color: #b91c1c; }
    `;
  }

  async downloadProfitPDF(): Promise<void> {
    if (this.profitReportList.length === 0) return;
    this.isExportingPdf = true;

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    host.style.width = '190mm';
    host.style.background = '#ffffff';
    host.innerHTML = `<style>${this.getReportStyles()}</style>${this.buildReportHtml()}`;
    document.body.appendChild(host);

    try {
      const scale = 2;
      const hostRect = host.getBoundingClientRect();
      const thead = host.querySelector('.items-table thead') as HTMLElement | null;
      const rows = Array.from(
        host.querySelectorAll('.items-table tbody tr, .items-table tfoot tr')
      ) as HTMLElement[];

      const theadTopPx = thead
        ? Math.round((thead.getBoundingClientRect().top - hostRect.top) * scale)
        : 0;
      const theadHeightPx = thead
        ? Math.round(thead.getBoundingClientRect().height * scale)
        : 0;

      const rowBounds = rows.map((tr) => {
        const rect = tr.getBoundingClientRect();
        return {
          top: Math.round((rect.top - hostRect.top) * scale),
          bottom: Math.round((rect.bottom - hostRect.top) * scale)
        };
      });

      const fullCanvas = await html2canvas(host, {
        scale,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidthMm = 190;   // A4 width (210mm) - 20mm horizontal margins
      const pageHeightMm = 277; // A4 height (297mm) - 20mm vertical margins
      const pxPerMm = fullCanvas.width / pdfWidthMm;
      const maxPageHeightPx = Math.floor(pageHeightMm * pxPerMm);

      const addSliceToPdf = (
        startPx: number,
        endPx: number,
        repeatHeader: boolean,
        isFirstPage: boolean
      ) => {
        const contentHeightPx = endPx - startPx;
        if (contentHeightPx <= 0) return;

        const headerOffsetPx = repeatHeader ? theadHeightPx : 0;
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = fullCanvas.width;
        pageCanvas.height = headerOffsetPx + contentHeightPx;

        const ctx = pageCanvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

        // Repeat table header at the top of continuation pages
        if (repeatHeader && theadHeightPx > 0) {
          ctx.drawImage(
            fullCanvas,
            0, theadTopPx, fullCanvas.width, theadHeightPx,
            0, 0, fullCanvas.width, theadHeightPx
          );
        }

        // Draw only the exact rows belonging to this page
        ctx.drawImage(
          fullCanvas,
          0, startPx, fullCanvas.width, contentHeightPx,
          0, headerOffsetPx, fullCanvas.width, contentHeightPx
        );

        if (!isFirstPage) {
          pdf.addPage();
        }

        const sliceHeightMm = pageCanvas.height / pxPerMm;
        pdf.addImage(pageCanvas.toDataURL('image/png'), 'PNG', 10, 10, pdfWidthMm, sliceHeightMm);
      };

      if (rowBounds.length === 0 || fullCanvas.height <= maxPageHeightPx) {
        addSliceToPdf(0, fullCanvas.height, false, true);
      } else {
        let sliceStartPx = 0;
        let isFirstPage = true;
        let rowIndex = 0;

        while (rowIndex < rowBounds.length) {
          const availableHeightPx = isFirstPage
            ? maxPageHeightPx
            : maxPageHeightPx - theadHeightPx;

          let lastFitIndex = rowIndex;
          while (
            lastFitIndex + 1 < rowBounds.length &&
            rowBounds[lastFitIndex + 1].bottom - sliceStartPx <= availableHeightPx
          ) {
            lastFitIndex++;
          }

          const sliceEndPx = rowBounds[lastFitIndex].bottom;
          addSliceToPdf(sliceStartPx, sliceEndPx, !isFirstPage, isFirstPage);

          rowIndex = lastFitIndex + 1;
          if (rowIndex < rowBounds.length) {
            sliceStartPx = rowBounds[rowIndex].top;
            isFirstPage = false;
          }
        }
      }

      const { fromDate, toDate } = this.profitSearchForm.value;
      const suffix = fromDate && toDate ? `${fromDate}_to_${toDate}` : 'All';
      pdf.save(`Profit_Report_${suffix}.pdf`);
    } finally {
      host.remove();
      this.isExportingPdf = false;
    }
  }
  get totalPages(): number {
    if (this.totalItems <= 0) return 1;
    return Math.ceil(this.totalItems / this.pageSize);
  }

  onPageSizeChange(): void {
    this.searchProfit(1);
  }
  

  viewDateDetails(issueDate: string): void {
    if (!issueDate) return;
    // Extract YYYY-MM-DD directly when ISO string is returned to avoid UTC timezone day-shifts
    const isoMatch = String(issueDate).match(/^(\d{4}-\d{2}-\d{2})/);
    const formattedDate = isoMatch
      ? isoMatch[1]
      : this.toLocalDateString(new Date(issueDate));

    this.router.navigate(['/main/profitDetail', formattedDate]);
  }
}
