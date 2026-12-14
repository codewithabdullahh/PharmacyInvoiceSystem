import { Component } from '@angular/core';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { ReportService } from '../Services/report.service';
import { ActivatedRoute } from '@angular/router';
import { ReportData } from '../Model/report';
import { NotificationService } from '../Services/notification.service';

export interface IndexedReportItem extends ReportData {
  serialNo: number;
}

export interface CompanyGroup {
  companyName: string;
  items: IndexedReportItem[];
  subTotalQuantity: number;
  subTotalBonus: number;
  subTotalAmount: number;
}

interface PaginatedRenderRow {
  type: 'group' | 'item';
  companyName?: string;
  item?: IndexedReportItem;
}

interface BillPageChunk {
  rows: PaginatedRenderRow[];
  isFirst: boolean;
  includeSummary: boolean;
}

@Component({
  selector: 'app-view-bill',
  templateUrl: './view-bill.component.html',
  styleUrl: './view-bill.component.css'
})
export class ViewBillComponent {
  reportDataRespone: ReportData[] = [];
  isDownloading: boolean = false;
  isThermalDownloading: boolean = false;

  constructor(
    private reportService: ReportService,
    private route: ActivatedRoute,
    private notificationService: NotificationService
  ) { }

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      const reportId = params.get('reportId');
      const customerId = params.get('customerId');
      this.getReportData(reportId, customerId);
    });
  }

  getReportData(reportId: string | null, customerId: string | null) {
    this.reportService.getReportData(reportId, customerId).subscribe({
      next: (data: any) => {
        this.reportDataRespone = data || [];
      },
      error: (err: any) => {
        this.notificationService.excpetionHandle(err);
      }
    });
  }

  get groupedReportData(): CompanyGroup[] {
    const groupMap = new Map<string, ReportData[]>();

    for (const item of this.reportDataRespone) {
      const key = (item.companyName || 'General').trim();
      if (!groupMap.has(key)) {
        groupMap.set(key, []);
      }
      groupMap.get(key)!.push(item);
    }

    let serialCounter = 1;
    const groups: CompanyGroup[] = [];

    groupMap.forEach((items, companyName) => {
      const indexedItems: IndexedReportItem[] = items.map(item => ({
        ...item,
        serialNo: serialCounter++
      }));

      groups.push({
        companyName,
        items: indexedItems,
        subTotalQuantity: indexedItems.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
        subTotalBonus: indexedItems.reduce((sum, i) => sum + (Number(i.bonus) || 0), 0),
        subTotalAmount: indexedItems.reduce((sum, i) => sum + (Number(i.amount) || 0), 0)
      });
    });

    return groups;
  }

  get totalQuantity(): number {
    return this.reportDataRespone.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }

  get totalBonus(): number {
    return this.reportDataRespone.reduce((sum, item) => sum + (Number(item.bonus) || 0), 0);
  }

  get grandTotal(): number {
    if (this.reportDataRespone.length > 0 && this.reportDataRespone[0].totalPrice != null) {
      return Number(this.reportDataRespone[0].totalPrice);
    }
    return this.reportDataRespone.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }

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
      .k { color: #475569; display: inline-block; width: 104px; }
      .items-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      .items-table th { background: #0f172a; color: #fff; font-weight: 600; font-size: 11px; padding: 5px 5px; border: 1px solid #0f172a; text-align: left; white-space: nowrap; }
      .items-table td { padding: 4.5px 5px; border: 1px solid #cbd5e1; font-size: 11.5px; line-height: 1.3; color: #1e293b; }
      .items-table tbody tr.item-row:nth-child(even) { background: #f8fafc; }
      .group-row td {
        background: #e2e8f0 !important;
        color: #0f172a;
        font-weight: 700;
        font-size: 11.5px;
        letter-spacing: 0.3px;
        padding: 5px 7px;
        border: 1px solid #94a3b8;
        text-transform: uppercase;
      }
      .sum-row td { background: #f1f5f9; font-size: 11.5px; padding: 5px 5px; }
      .tc { text-align: center !important; }
      .tr { text-align: right !important; }
      .bold { font-weight: 700; }
      .muted { color: #64748b; }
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

  private buildPaginatedInvoiceHtml(): string {
    const items = this.reportDataRespone;
    const groups = this.groupedReportData;
    const first = items[0];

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

    const flatRenderRows: PaginatedRenderRow[] = [];
    for (const grp of groups) {
      flatRenderRows.push({ type: 'group', companyName: grp.companyName });
      for (const item of grp.items) {
        flatRenderRows.push({ type: 'item', item });
      }
    }

    const renderRowHtml = (row: PaginatedRenderRow): string => {
      if (row.type === 'group') {
        return `
          <tr class="group-row">
            <td colspan="9">${esc(row.companyName)}</td>
          </tr>
        `;
      }
      const r = row.item!;
      return `
        <tr class="item-row">
          <td class="tc muted">${r.serialNo}</td>
          <td class="bold">${esc(r.productName)}</td>
          <td class="tc">${esc(r.pack)}</td>
          <td class="tc bold">${r.quantity ?? ''}</td>
          <td class="tc">${r.bonus || '-'}</td>
          <td class="tr">${fmtNum(r.retailPrize)}</td>
          <td class="tr">${fmtNum(r.retail_Net)}</td>
          <td class="tc">${r.discount ?? 0}%</td>
          <td class="tr bold">${fmtNum(r.amount)}</td>
        </tr>
      `;
    };

    const firstHeaderHtml = `
      <div class="header">
        <div>
          <h1 class="title">S.A TRADERS</h1>
          <p class="subtitle">WHOLESALER OF HERBAL MEDICINE</p>
        </div>
        <div class="meta">
          <div class="badge">SALES INVOICE</div>
          <div><b>Mobile No:</b> 0335-4651405</div>
          <div><b>Date:</b> ${fmtDate(first?.createdOn)}</div>
        </div>
      </div>
      <div class="divider"></div>
      <div class="info-grid">
        <div class="info-card bill-to">
          <div class="sec-label">BILL TO</div>
          <div><span class="k">Customer Code:</span> <b>${esc(first?.customerCode)}</b></div>
          <div><span class="k">Customer Name:</span> <b>${esc(first?.customerName)}</b></div>
          <div><span class="k">Address:</span> ${esc(first?.customerAddress)}</div>
        </div>
        <div class="info-card inv-det">
          <div class="sec-label">INVOICE DETAILS</div>
          <div><span class="k">Invoice Date:</span> <b>${fmtDate(first?.createdOn)}</b></div>
          <div><span class="k">Prepared By:</span> Azeem</div>
          <div><span class="k">Total Items:</span> ${items.length}</div>
        </div>
      </div>
    `;

    const contHeaderHtml = `
      <div class="cont-header">
        <div><b>S.A TRADERS</b> — ${esc(first?.customerName)} (${esc(first?.customerCode)})</div>
        <div>Date: <b>${fmtDate(first?.createdOn)}</b></div>
      </div>
    `;

    const summarySectionHtml = `
      <div class="bottom-sec">
        <div class="terms">
          <b>Terms & Notes:</b>
          <ul>
            <li>Goods once sold will not be taken back or exchanged without prior approval.</li>
            <li>Please check stock, batch, and expiry at the time of delivery.</li>
          </ul>
        </div>
        <div class="totals">
          <div class="t-row"><span>Total Items:</span><span>${items.length}</span></div>
          <div class="t-row"><span>Total Qty / Bonus:</span><span>${this.totalQuantity} + ${this.totalBonus}</span></div>
          <div class="t-row grand"><span>Grand Total (PKR):</span><span>${fmtNum(this.grandTotal)}</span></div>
        </div>
      </div>
      <div class="sigs">
        <div class="sig"><div class="line"></div>Customer Signature & Stamp</div>
        <div class="sig"><div class="line"></div>Authorized Signature (S.A Traders)</div>
      </div>
    `;

    const allRowsHtml = flatRenderRows.map(renderRowHtml).join('');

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
              <th class="tc" style="width:32px">#</th>
              <th>Product Name</th>
              <th class="tc">Pack</th>
              <th class="tc">Qty</th>
              <th class="tc">Bonus</th>
              <th class="tr">Retail</th>
              <th class="tr">Retail/Net</th>
              <th class="tc">Disc %</th>
              <th class="tr">Amount</th>
            </tr>
          </thead>
          <tbody id="m-tbody">${allRowsHtml}</tbody>
          <tfoot id="m-tfoot">
            <tr class="sum-row">
              <td colspan="3" class="tr bold">Total Units:</td>
              <td class="tc bold">${this.totalQuantity}</td>
              <td class="tc bold">${this.totalBonus || '-'}</td>
              <td colspan="3" class="tr bold">Sub Total:</td>
              <td class="tr bold">${fmtNum(this.grandTotal)}</td>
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

    let chunks: BillPageChunk[] = [];

    if (singlePageTotalH <= maxSinglePageHeight) {
      chunks = [
        {
          rows: flatRenderRows,
          isFirst: true,
          includeSummary: true
        }
      ];
    } else {
      const footerBarH = 24;
      const maxMultiPageHeight = maxSinglePageHeight - footerBarH;

      let currentRows: PaginatedRenderRow[] = [];
      let isFirst = true;
      let usedHeight = firstHeaderH + theadH;

      for (let i = 0; i < flatRenderRows.length; i++) {
        const currentRow = flatRenderRows[i];
        const rH = rowHeights[i] || 24.5;

        const nextRowH =
          currentRow.type === 'group' && i + 1 < flatRenderRows.length
            ? (rowHeights[i + 1] || 24.5)
            : 0;

        if (currentRows.length > 0 && usedHeight + rH + nextRowH > maxMultiPageHeight) {
          chunks.push({ rows: currentRows, isFirst, includeSummary: false });
          currentRows = [];
          isFirst = false;
          usedHeight = contHeaderH + theadH;
        }

        currentRows.push(currentRow);
        usedHeight += rH;
      }

      if (usedHeight + tfootH + summaryH <= maxMultiPageHeight) {
        chunks.push({ rows: currentRows, isFirst, includeSummary: true });
      } else {
        chunks.push({ rows: currentRows, isFirst, includeSummary: false });
        chunks.push({ rows: [], isFirst: false, includeSummary: true });
      }
    }

    const totalPages = chunks.length;

    return chunks.map((chunk, idx) => {
      const isLastOverall = idx === totalPages - 1;
      const topHtml = chunk.isFirst ? firstHeaderHtml : contHeaderHtml;
      const rowsHtml = chunk.rows.map(renderRowHtml).join('');

      const tfootHtml = chunk.includeSummary
        ? `
          <tfoot>
            <tr class="sum-row">
              <td colspan="3" class="tr bold">Total Units:</td>
              <td class="tc bold">${this.totalQuantity}</td>
              <td class="tc bold">${this.totalBonus || '-'}</td>
              <td colspan="3" class="tr bold">Sub Total:</td>
              <td class="tr bold">${fmtNum(this.grandTotal)}</td>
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
                    <th class="tc" style="width:32px">#</th>
                    <th>Product Name</th>
                    <th class="tc">Pack</th>
                    <th class="tc">Qty</th>
                    <th class="tc">Bonus</th>
                    <th class="tr">Retail</th>
                    <th class="tr">Retail/Net</th>
                    <th class="tc">Disc %</th>
                    <th class="tr">Amount</th>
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
    if (this.reportDataRespone.length === 0) return;
    this.isDownloading = true;

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    host.innerHTML = `<style>${this.getInvoiceStyles()}</style>${this.buildPaginatedInvoiceHtml()}`;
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

      const customerName = this.reportDataRespone[0]?.customerName || 'Invoice';
      pdf.save(`${customerName.replace(/\s+/g, '_')}_Bill.pdf`);
    } finally {
      host.remove();
      this.isDownloading = false;
    }
  }

  printContent(): void {
    if (this.reportDataRespone.length === 0) return;

    const existing = document.getElementById('singlePrintIframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'singlePrintIframe';
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    doc.open();
    doc.write(`<!DOCTYPE html><html><head><title></title><style>${this.getInvoiceStyles()}</style></head><body>${this.buildPaginatedInvoiceHtml()}</body></html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  }

  private getThermalStyles(): string {
    return `
      @page { size: 80mm auto; margin: 0mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body {
        margin: 0;
        padding: 0;
        width: 80mm;
        background: #ffffff;
        color: #000000;
        font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
        font-size: 11px;
        line-height: 1.3;
      }
      .thermal-sheet {
        width: 80mm;
        padding: 4mm 3.5mm 6mm 3.5mm;
        background: #ffffff;
      }
      .t-center { text-align: center; }
      .t-right { text-align: right; }
      .t-left { text-align: left; }
      .t-bold { font-weight: 700; }
      .t-title { font-size: 16px; font-weight: 800; letter-spacing: 0.5px; margin: 0; }
      .t-sub { font-size: 9.5px; font-weight: 600; margin: 1px 0 4px 0; }
      .t-badge {
        display: inline-block;
        border: 1px solid #000;
        padding: 1px 8px;
        font-size: 10px;
        font-weight: 700;
        margin: 2px 0 4px 0;
      }
      .t-dash { border-top: 1px dashed #000; margin: 5px 0; }
      .t-solid { border-top: 1.5px solid #000; margin: 5px 0; }
      .t-meta { font-size: 10px; line-height: 1.4; }
      .t-meta-row { display: flex; justify-content: space-between; gap: 4px; }
      .t-table { width: 100%; border-collapse: collapse; margin-top: 4px; }
      .t-table th {
        font-size: 9.5px;
        font-weight: 700;
        border-top: 1px solid #000;
        border-bottom: 1px solid #000;
        padding: 3px 2px;
        white-space: nowrap;
      }
      .t-table td {
        font-size: 10px;
        padding: 3.5px 2px;
        border-bottom: 1px dashed #94a3b8;
        vertical-align: top;
      }
      .t-group-row td {
        background: #e2e8f0 !important;
        color: #000000;
        font-weight: 800;
        font-size: 10px;
        padding: 3px 4px;
        border-top: 1px solid #000;
        border-bottom: 1px solid #000;
        text-transform: uppercase;
      }
      .prod-name { font-weight: 700; font-size: 10.5px; word-break: break-word; }
      .prod-sub { font-size: 9px; color: #333; }
      .t-totals { margin-top: 5px; font-size: 10.5px; }
      .t-tot-row { display: flex; justify-content: space-between; padding: 2px 0; }
      .t-grand {
        display: flex;
        justify-content: space-between;
        font-size: 13px;
        font-weight: 800;
        border-top: 1.5px solid #000;
        border-bottom: 1.5px solid #000;
        padding: 4px 0;
        margin-top: 3px;
      }
      .t-terms { font-size: 9px; margin-top: 6px; line-height: 1.3; }
      .t-terms ul { padding-left: 13px; margin: 2px 0 0 0; }
      .t-sig { margin-top: 18px; display: flex; justify-content: space-between; font-size: 9px; font-weight: 600; }
      .t-sig div { width: 45%; border-top: 1px solid #000; text-align: center; padding-top: 2px; }
      .t-footer { text-align: center; font-size: 9.5px; font-weight: 600; margin-top: 8px; }
    `;
  }

  private buildThermalHtml(): string {
    const items = this.reportDataRespone;
    const groups = this.groupedReportData;
    const first = items[0];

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

    const groupedRowsHtml = groups.map(grp => {
      const headerRow = `
        <tr class="t-group-row">
          <td colspan="3">${esc(grp.companyName)}</td>
        </tr>
      `;
      const productRows = grp.items.map(r => `
        <tr>
          <td class="t-left">
            <div class="prod-name">${r.serialNo}. ${esc(r.productName)}</div>
            <div class="prod-sub">
              ${r.pack ? esc(r.pack) + ' | ' : ''}Net: ${fmtNum(r.retail_Net)}${r.discount ? ' | Disc: ' + r.discount + '%' : ''}
            </div>
          </td>
          <td class="t-center t-bold">${r.quantity ?? 0}${r.bonus ? '+' + r.bonus : ''}</td>
          <td class="t-right t-bold">${fmtNum(r.amount)}</td>
        </tr>
      `).join('');

      return headerRow + productRows;
    }).join('');

    return `
      <div class="thermal-sheet" id="thermalSheetContent">
        <div class="t-center">
          <h1 class="t-title">S.A TRADERS</h1>
          <div class="t-sub">WHOLESALER OF HERBAL MEDICINE</div>
          <div class="t-sub">Mobile: 0335-4651405</div>
          <div class="t-badge">SALES INVOICE</div>
        </div>

        <div class="t-dash"></div>

        <div class="t-meta">
          <div class="t-meta-row">
            <span><b>Date:</b> ${fmtDate(first?.createdOn)}</span>
            <span><b>By:</b> Azeem</span>
          </div>
          <div><b>Code:</b> ${esc(first?.customerCode)}</div>
          <div><b>Customer:</b> ${esc(first?.customerName)}</div>
          ${first?.customerAddress ? `<div><b>Addr:</b> ${esc(first?.customerAddress)}</div>` : ''}
        </div>

        <table class="t-table">
          <thead>
            <tr>
              <th class="t-left">Item / Details</th>
              <th class="t-center">Qty+B</th>
              <th class="t-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${groupedRowsHtml}
          </tbody>
        </table>

        <div class="t-totals">
          <div class="t-tot-row">
            <span>Total Items:</span>
            <span class="t-bold">${items.length}</span>
          </div>
          <div class="t-tot-row">
            <span>Total Qty / Bonus:</span>
            <span class="t-bold">${this.totalQuantity} + ${this.totalBonus}</span>
          </div>
          <div class="t-grand">
            <span>GRAND TOTAL (PKR)</span>
            <span>${fmtNum(this.grandTotal)}</span>
          </div>
        </div>

        <div class="t-terms">
          <b>Terms & Notes:</b>
          <ul>
            <li>Goods once sold will not be taken back or exchanged without prior approval.</li>
            <li>Please check stock, batch & expiry on delivery.</li>
          </ul>
        </div>

        <div class="t-sig">
          <div>Customer Sign</div>
          <div>S.A Traders</div>
        </div>

        <div class="t-footer">Thank you for your business!</div>
      </div>
    `;
  }

  printThermal(): void {
    if (this.reportDataRespone.length === 0) return;

    const existing = document.getElementById('thermalPrintIframe');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'thermalPrintIframe';
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    doc.open();
    doc.write(`<!DOCTYPE html><html><head><title></title><style>${this.getThermalStyles()}</style></head><body>${this.buildThermalHtml()}</body></html>`);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 150);
  }

  async downloadThermalPDF(): Promise<void> {
    if (this.reportDataRespone.length === 0) return;
    this.isThermalDownloading = true;

    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    host.style.width = '80mm';
    host.innerHTML = `<style>${this.getThermalStyles()}</style>${this.buildThermalHtml()}`;
    document.body.appendChild(host);

    try {
      const sheet = host.querySelector('#thermalSheetContent') as HTMLElement;
      const canvas = await html2canvas(sheet, {
        scale: 2.5,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdfWidthMm = 80;
      const pdfHeightMm = (canvas.height * pdfWidthMm) / canvas.width;

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [pdfWidthMm, pdfHeightMm]
      });

      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidthMm, pdfHeightMm);

      const customerName = this.reportDataRespone[0]?.customerName || 'Invoice';
      pdf.save(`${customerName.replace(/\s+/g, '_')}_Thermal_Receipt.pdf`);

      canvas.width = 0;
      canvas.height = 0;
    } finally {
      host.remove();
      this.isThermalDownloading = false;
    }
  }
}
