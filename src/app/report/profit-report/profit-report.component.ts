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

  private getReportStyles(): string {
    return `
      @page { size: A4 portrait; margin: 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { margin: 0; padding: 0; font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; color: #1e293b; background: #fff; }
      .report-sheet { width: 100%; background: #fff; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; }
      .title { font-size: 24px; font-weight: 800; letter-spacing: 0.6px; color: #0f172a; margin: 0 0 2px 0; }
      .subtitle { font-size: 11px; font-weight: 600; color: #475569; letter-spacing: 0.8px; margin: 0; }
      .meta { text-align: right; font-size: 11.5px; line-height: 1.4; }
      .badge { display: inline-block; background: #0f172a; color: #fff; font-weight: 700; font-size: 11px; letter-spacing: 0.8px; padding: 3px 10px; border-radius: 3px; margin-bottom: 4px; }
      .divider { height: 2px; background: #0f172a; margin: 8px 0 12px 0; }
      .kpi-grid { display: flex; gap: 10px; margin-bottom: 12px; }
      .kpi-card { flex: 1; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 10px; background: #f8fafc; }
      .kpi-card.kpi-highlight { background: #0f172a; color: #fff; border-color: #0f172a; }
      .kpi-lbl { font-size: 9.5px; font-weight: 700; letter-spacing: 0.5px; opacity: 0.8; margin-bottom: 3px; }
      .kpi-val { font-size: 15px; font-weight: 800; }
      .items-table { width: 100%; border-collapse: collapse; }
      .items-table thead { display: table-header-group; }
      .items-table tr { break-inside: avoid; page-break-inside: avoid; }
      .items-table th { background: #0f172a; color: #fff; font-weight: 600; font-size: 11px; padding: 6px; border: 1px solid #0f172a; text-align: left; }
      .items-table td { padding: 6px; border: 1px solid #cbd5e1; font-size: 11.5px; }
      .items-table tbody tr:nth-child(even) { background: #f8fafc; }
      .sum-row td { background: #f1f5f9; font-size: 11.5px; padding: 6px; }
      .tc { text-align: center !important; }
      .tr { text-align: right !important; }
      .bold { font-weight: 700; }
      .muted { color: #64748b; }
      .profit-pos { color: #15803d; }
      .profit-neg { color: #b91c1c; }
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

  async downloadProfitPDF(): Promise<void> {
    if (this.profitReportList.length === 0) return;
    this.isExportingPdf = true;

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    host.style.width = '190mm';
    host.style.background = '#fff';
    host.innerHTML = `<style>${this.getReportStyles()}</style>${this.buildReportHtml()}`;
    document.body.appendChild(host);

    try {
      const canvas = await html2canvas(host, {
        scale: 1.75,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = 190;
      const pageHeight = 277;
      const imgHeight = (canvas.height * pdfWidth) / canvas.width;

      let heightLeft = imgHeight;
      let position = 10;

      pdf.addImage(imgData, 'JPEG', 10, position, pdfWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight + 10;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 10, position, pdfWidth, imgHeight);
        heightLeft -= pageHeight;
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
    const dt = new Date(issueDate);
    const formattedDate = isNaN(dt.getTime())
      ? issueDate.split('T')[0]
      : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

    this.router.navigate(['/main/profitDetail', formattedDate]);
  }
}
