import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ProductService } from '../../Services/product.service';
import { NotificationService } from '../../Services/notification.service';
import { DailyProfitDetailItem } from '../../Model/report';
import { ReportService } from '../../Services/report.service';

interface ProfitPageChunk {
  rows: DailyProfitDetailItem[];
  startIdx: number;
  isFirst: boolean;
  includeSummary: boolean;
}

@Component({
  selector: 'app-profit-detail',
  templateUrl: './profit-detail.component.html',
  styleUrl: './profit-detail.component.css'
})
export class ProfitDetailComponent {
  issueDate: string = '';
  detailList: DailyProfitDetailItem[] = [];
  isLoading: boolean = false;
  isDownloading: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private productService: ReportService,
    private notificationService: NotificationService
  ) { }

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      const dateParam = params.get('issueDate') || '';
      this.issueDate = dateParam.split('T')[0];
      if (this.issueDate) {
        this.getDailyProfitDetails();
      }
    });
  }

  getDailyProfitDetails(): void {
    this.isLoading = true;
    this.productService
      .GetReportsProfitWithIssueDate(this.issueDate)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (data: any[]) => {
          this.detailList = data || [];
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
        }
      });
  }

  get totalSales(): number {
    return this.detailList.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  }

  get totalProfit(): number {
    return this.detailList.reduce((sum, item) => sum + (Number(item.profit) || 0), 0);
  }

  get overallMargin(): number {
    if (this.totalSales <= 0) return 0;
    return (this.totalProfit / this.totalSales) * 100;
  }

  getRowMargin(item: DailyProfitDetailItem): number {
    const sales = Number(item.totalPrice) || 0;
    if (sales <= 0) return 0;
    return ((Number(item.profit) || 0) / sales) * 100;
  }

  // =========================================================
  // EXACT SAME A4 PRINT & PDF ENGINE AS ViewBillComponent
  // =========================================================
  private getInvoiceStyles(): string {
    return `
      @page { size: A4 portrait; margin: 0mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { margin: 0; padding: 0; font-family: 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; color: #1e293b; background: #fff; }
      .a4-sheet {
        width: 210mm;
        height: 296.5mm;
        padding: 10mm;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        overflow: hidden;
        background: #fff;
      }
      .page-break { page-break-after: always; break-after: page; }
      .sheet-body { flex: 1; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; }
      .title { font-size: 24px; font-weight: 800; letter-spacing: 0.6px; color: #0f172a; margin: 0 0 2px 0; }
      .subtitle { font-size: 11px; font-weight: 600; color: #475569; letter-spacing: 0.8px; margin: 0; }
      .meta { text-align: right; font-size: 11.5px; line-height: 1.35; }
      .badge { display: inline-block; background: #0f172a; color: #fff; font-weight: 700; font-size: 11px; letter-spacing: 0.8px; padding: 3px 10px; border-radius: 3px; margin-bottom: 4px; }
      .divider { height: 2px; background: #0f172a; margin: 8px 0 10px 0; }
      .cont-header {
        display: flex; justify-content: space-between; align-items: center;
        background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px;
        padding: 5px 10px; margin-bottom: 8px; font-size: 11.5px; color: #0f172a;
      }
      .info-grid { display: flex; gap: 12px; margin-bottom: 10px; }
      .info-card { border: 1px solid #cbd5e1; border-radius: 4px; padding: 7px 10px; background: #f8fafc; font-size: 11.5px; line-height: 1.4; }
      .bill-to { flex: 1.4; }
      .inv-det { flex: 1; }
      .sec-label { font-size: 10px; font-weight: 700; letter-spacing: 0.6px; color: #64748b; border-bottom: 1px solid #e2e8f0; padding-bottom: 2px; margin-bottom: 4px; }
      .k { color: #475569; display: inline-block; width: 108px; }
      .items-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      .items-table th { background: #0f172a; color: #fff; font-weight: 600; font-size: 11px; padding: 5px 5px; border: 1px solid #0f172a; text-align: left; white-space: nowrap; }
      .items-table td { padding: 4.5px 5px; border: 1px solid #cbd5e1; font-size: 11.5px; line-height: 1.3; color: #1e293b; }
      .items-table tbody tr:nth-child(even) { background: #f8fafc; }
      .sum-row td { background: #f1f5f9; font-size: 11.5px; padding: 5px 5px; }
      .tc { text-align: center !important; }
      .tr { text-align: right !important; }
      .bold { font-weight: 700; }
      .muted { color: #64748b; }
      .pos { color: #15803d; }
      .neg { color: #b91c1c; }
      .bottom-sec { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-top: 4px; }
      .terms { flex: 1.3; font-size: 10.5px; color: #475569; line-height: 1.35; }
      .terms ul { padding-left: 15px; margin: 3px 0 0 0; }
      .terms li { margin-bottom: 2px; }
      .totals { flex: 0.9; border: 1px solid #cbd5e1; border-radius: 4px; overflow: hidden; }
      .t-row { display: flex; justify-content: space-between; padding: 4.5px 9px; border-bottom: 1px solid #e2e8f0; font-size: 11.5px; }
      .t-row.grand { background: #0f172a; color: #fff; font-weight: 700; font-size: 13px; border-bottom: none; padding: 6px 9px; }
      .sigs { display: flex; justify-content: space-between; margin-top: 26px; padding-top: 4px; }
      .sig { width: 200px; text-align: center; font-size: 10.5px; font-weight: 600; color: #475569; }
      .sig .line { border-top: 1px solid #334155; margin-bottom: 4px; }
      .page-footer {
        display: flex; justify-content: space-between; align-items: center;
        border-top: 1px solid #cbd5e1; padding-top: 4px; font-size: 10.5px; color: #475569;
      }
    `;
  }

  private buildPaginatedReportHtml(): string {
    const items = this.detailList;

    const esc = (v: any) =>
      v == null ? '' : String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmtNum = (n: any) =>
      (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtDate = (d: any) => {
      if (!d) return '';
      const dt = new Date(d);
      return isNaN(dt.getTime())
        ? String(d)
        : `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
    };
    const fmtTime = (d: any) => {
      if (!d) return '-';
      const dt = new Date(d);
      return isNaN(dt.getTime())
        ? '-'
        : dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    const firstHeaderHtml = `
      <div class="header">
        <div>
          <h1 class="title">S.A TRADERS</h1>
          <p class="subtitle">WHOLESALER OF HERBAL MEDICINE</p>
        </div>
        <div class="meta">
          <div class="badge">PROFIT STATEMENT</div>
          <div><b>Mobile No:</b> 0335-4651405</div>
          <div><b>Issue Date:</b> ${fmtDate(this.issueDate)}</div>
        </div>
      </div>
      <div class="divider"></div>
      <div class="info-grid">
        <div class="info-card bill-to">
          <div class="sec-label">REPORT DETAILS</div>
          <div><span class="k">Statement Type:</span> <b>Daily Bill-Wise Profit Report</b></div>
          <div><span class="k">Issue Date:</span> <b>${fmtDate(this.issueDate)}</b></div>
          <div><span class="k">Prepared By:</span> Azeem</div>
        </div>
        <div class="info-card inv-det">
          <div class="sec-label">DAILY SUMMARY</div>
          <div><span class="k">Total Bills:</span> <b>${items.length}</b></div>
          <div><span class="k">Total Sales:</span> <b>PKR ${fmtNum(this.totalSales)}</b></div>
          <div><span class="k">Net Margin:</span> <b>${this.overallMargin.toFixed(1)}%</b></div>
        </div>
      </div>
    `;

    const contHeaderHtml = `
      <div class="cont-header">
        <div><b>S.A TRADERS</b> — Daily Profit Statement</div>
        <div>Issue Date: <b>${fmtDate(this.issueDate)}</b></div>
      </div>
    `;

    const summarySectionHtml = `
      <div class="bottom-sec">
        <div class="terms">
          <b>Statement Notes:</b>
          <ul>
            <li>All amounts are calculated in PKR after invoice-level discounts.</li>
            <li>Internal management profit statement — S.A Traders.</li>
          </ul>
        </div>
        <div class="totals">
          <div class="t-row"><span>Total Invoices:</span><span>${items.length}</span></div>
          <div class="t-row"><span>Total Sales (PKR):</span><span>${fmtNum(this.totalSales)}</span></div>
          <div class="t-row grand"><span>Net Profit (PKR):</span><span>${fmtNum(this.totalProfit)}</span></div>
        </div>
      </div>
      <div class="sigs">
        <div class="sig"><div class="line"></div>Prepared By (Azeem)</div>
        <div class="sig"><div class="line"></div>Authorized Signature (S.A Traders)</div>
      </div>
    `;

    const allRowsHtml = items.map((r, rIdx) => {
      const margin = this.getRowMargin(r);
      const pClass = (Number(r.profit) || 0) >= 0 ? 'pos' : 'neg';
      return `
        <tr>
          <td class="tc muted">${rIdx + 1}</td>
          <td class="tc">${esc(r.customerCode)}</td>
          <td class="bold">${esc(r.customerName)}</td>
          <td class="tc muted">${fmtTime(r.createdOn)}</td>
          <td class="tr">${fmtNum(r.totalPrice)}</td>
          <td class="tr bold ${pClass}">${fmtNum(r.profit)}</td>
          <td class="tc bold ${pClass}">${margin.toFixed(1)}%</td>
        </tr>
      `;
    }).join('');

    const totalProfitClass = this.totalProfit >= 0 ? 'pos' : 'neg';

    // Measure exact rendered heights in offscreen A4 container
    const measureHost = document.createElement('div');
    measureHost.style.position = 'fixed';
    measureHost.style.left = '-9999px';
    measureHost.style.top = '0';
    measureHost.style.width = '210mm';
    measureHost.innerHTML = `
      <style>${this.getInvoiceStyles()}</style>
      <div style="width:210mm; padding:10mm; background:#fff;">
        <div id="m-first-hdr">${firstHeaderHtml}</div>
        <div id="m-cont-hdr">${contHeaderHtml}</div>
        <table class="items-table">
          <thead id="m-thead">
            <tr>
              <th class="tc" style="width:36px">#</th>
              <th class="tc" style="width:100px">Cust. Code</th>
              <th>Customer Name</th>
              <th class="tc" style="width:80px">Time</th>
              <th class="tr" style="width:110px">Bill Amount</th>
              <th class="tr" style="width:110px">Profit</th>
              <th class="tc" style="width:75px">Margin %</th>
            </tr>
          </thead>
          <tbody id="m-tbody">${allRowsHtml}</tbody>
          <tfoot id="m-tfoot">
            <tr class="sum-row">
              <td colspan="4" class="tr bold">Total (${items.length} Bills):</td>
              <td class="tr bold">${fmtNum(this.totalSales)}</td>
              <td class="tr bold ${totalProfitClass}">${fmtNum(this.totalProfit)}</td>
              <td class="tc bold ${totalProfitClass}">${this.overallMargin.toFixed(1)}%</td>
            </tr>
          </tfoot>
        </table>
        <div id="m-summary">${summarySectionHtml}</div>
      </div>
    `;
    document.body.appendChild(measureHost);

    const firstHeaderH = measureHost.querySelector('#m-first-hdr')?.getBoundingClientRect().height || 168;
    const contHeaderH = measureHost.querySelector('#m-cont-hdr')?.getBoundingClientRect().height || 38;
    const theadH = measureHost.querySelector('#m-thead')?.getBoundingClientRect().height || 26;
    const tfootH = measureHost.querySelector('#m-tfoot')?.getBoundingClientRect().height || 26;
    const summaryH = measureHost.querySelector('#m-summary')?.getBoundingClientRect().height || 148;
    const rowEls = Array.from(measureHost.querySelectorAll('#m-tbody tr'));
    const rowHeights = rowEls.map(tr => tr.getBoundingClientRect().height || 24.5);

    measureHost.remove();

    const maxSinglePageHeight = 1040;
    const totalRowsH = rowHeights.reduce((sum, h) => sum + h, 0);
    const singlePageTotalH = firstHeaderH + theadH + totalRowsH + tfootH + summaryH;

    let chunks: ProfitPageChunk[] = [];

    if (singlePageTotalH <= maxSinglePageHeight) {
      chunks = [{ rows: items, startIdx: 0, isFirst: true, includeSummary: true }];
    } else {
      const footerBarH = 24;
      const maxMultiPageHeight = maxSinglePageHeight - footerBarH;

      let currentRows: DailyProfitDetailItem[] = [];
      let currentStartIdx = 0;
      let isFirst = true;
      let usedHeight = firstHeaderH + theadH;

      for (let i = 0; i < items.length; i++) {
        const rH = rowHeights[i] || 24.5;
        if (currentRows.length > 0 && usedHeight + rH > maxMultiPageHeight) {
          chunks.push({ rows: currentRows, startIdx: currentStartIdx, isFirst, includeSummary: false });
          currentRows = [];
          currentStartIdx = i;
          isFirst = false;
          usedHeight = contHeaderH + theadH;
        }
        currentRows.push(items[i]);
        usedHeight += rH;
      }

      if (usedHeight + tfootH + summaryH <= maxMultiPageHeight) {
        chunks.push({ rows: currentRows, startIdx: currentStartIdx, isFirst, includeSummary: true });
      } else {
        chunks.push({ rows: currentRows, startIdx: currentStartIdx, isFirst, includeSummary: false });
        chunks.push({ rows: [], startIdx: items.length, isFirst: false, includeSummary: true });
      }
    }

    const totalPages = chunks.length;

    return chunks.map((chunk, idx) => {
      const isLastOverall = idx === totalPages - 1;
      const topHtml = chunk.isFirst ? firstHeaderHtml : contHeaderHtml;

      const rowsHtml = chunk.rows.map((r, rIdx) => {
        const margin = this.getRowMargin(r);
        const pClass = (Number(r.profit) || 0) >= 0 ? 'pos' : 'neg';
        return `
          <tr>
            <td class="tc muted">${chunk.startIdx + rIdx + 1}</td>
            <td class="tc">${esc(r.customerCode)}</td>
            <td class="bold">${esc(r.customerName)}</td>
            <td class="tc muted">${fmtTime(r.createdOn)}</td>
            <td class="tr">${fmtNum(r.totalPrice)}</td>
            <td class="tr bold ${pClass}">${fmtNum(r.profit)}</td>
            <td class="tc bold ${pClass}">${margin.toFixed(1)}%</td>
          </tr>
        `;
      }).join('');

      const tfootHtml = chunk.includeSummary
        ? `
          <tfoot>
            <tr class="sum-row">
              <td colspan="4" class="tr bold">Total (${items.length} Bills):</td>
              <td class="tr bold">${fmtNum(this.totalSales)}</td>
              <td class="tr bold ${totalProfitClass}">${fmtNum(this.totalProfit)}</td>
              <td class="tc bold ${totalProfitClass}">${this.overallMargin.toFixed(1)}%</td>
            </tr>
          </tfoot>
        `
        : '';

      const pageFooterHtml = totalPages > 1
        ? `
          <div class="page-footer">
            <span>${!chunk.includeSummary ? 'Continued on next page...' : ''}</span>
            <span class="bold">Page ${idx + 1} of ${totalPages}</span>
          </div>
        `
        : '';

      return `
        <div class="a4-sheet ${isLastOverall ? '' : 'page-break'}">
          <div class="sheet-body">
            ${topHtml}
            <table class="items-table">
              ${chunk.rows.length > 0 ? `
                <thead>
                  <tr>
                    <th class="tc" style="width:36px">#</th>
                    <th class="tc" style="width:100px">Cust. Code</th>
                    <th>Customer Name</th>
                    <th class="tc" style="width:80px">Time</th>
                    <th class="tr" style="width:110px">Bill Amount</th>
                    <th class="tr" style="width:110px">Profit</th>
                    <th class="tc" style="width:75px">Margin %</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              ` : ''}
              ${tfootHtml}
            </table>
            ${chunk.includeSummary ? summarySectionHtml : ''}
          </div>
          ${pageFooterHtml}
        </div>
      `;
    }).join('');
  }

  async downloadPDF(): Promise<void> {
    if (this.detailList.length === 0) return;
    this.isDownloading = true;

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    host.innerHTML = `<style>${this.getInvoiceStyles()}</style>${this.buildPaginatedReportHtml()}`;
    document.body.appendChild(host);

    try {
      const sheets = Array.from(host.querySelectorAll('.a4-sheet')) as HTMLElement[];
      const pdf = new jsPDF('p', 'mm', 'a4');

      for (let i = 0; i < sheets.length; i++) {
        const canvas = await html2canvas(sheets[i], {
          scale: 1.75,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false
        });
        const imgData = canvas.toDataURL('image/jpeg', 0.94);
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
        canvas.width = 0;
        canvas.height = 0;
      }

      pdf.save(`Profit_Statement_${this.issueDate}.pdf`);
    } finally {
      host.remove();
      this.isDownloading = false;
    }
  }

  printContent(): void {
    if (this.detailList.length === 0) return;

    const existing = document.getElementById('profitDetailPrintIframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'profitDetailPrintIframe';
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    doc.open();
    doc.write(`<!DOCTYPE html><html><head><title></title><style>${this.getInvoiceStyles()}</style></head><body>${this.buildPaginatedReportHtml()}</body></html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  }
}
