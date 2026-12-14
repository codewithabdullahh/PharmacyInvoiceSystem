import { ChangeDetectorRef, Component } from '@angular/core';
import { FormBuilder, FormControl, FormGroup } from '@angular/forms';
import { ReportService } from '../../Services/report.service';
import { finalize, forkJoin } from 'rxjs';
import { NotificationService } from '../../Services/notification.service';
import { ReportData, ReportSearch } from '../../Model/report';
import { Router } from '@angular/router';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

interface BillPageChunk {
  rows: ReportData[];
  startIdx: number;
  isFirst: boolean;
  includeSummary: boolean;
}

@Component({
  selector: 'app-search-report',
  templateUrl: './search-report.component.html',
  styleUrl: './search-report.component.css'
})
export class SearchReportComponent {

  isSearching: boolean = false;
  isBulkProcessing: boolean = false;
  bulkProgressText: string = '';
  isDateModalOpen: boolean = false;
  bulkIssueDate: string = '';

  searched: boolean = false;
  loadingRowIndex: number | null = null;
  themeMenu: boolean = false;
  toggleMenuIndex: number | null = null;

  btnTxt = 'Search';
  searchFilter: any = '';
  pageNo: number = 1;
  orderBy: any = 'serialNo';
  pageSize: number = 15;
  totalItems: number = 0;

  submitted = false;
  reportSearchForm!: FormGroup;
  reportSearchResponse: ReportSearch[] = [];

  selectedBillsMap: Map<string, ReportSearch> = new Map<string, ReportSearch>();

  constructor(
    private formBuilder: FormBuilder,
    private reportService: ReportService,
    private notificationService: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.reportSearchForm = this.formBuilder.group({
      customerName: new FormControl(''),
      customerCode: new FormControl(''),
      issueDate: new FormControl(''),
    });
  }

  resetSearchOption() {
    this.reportSearchForm.reset({
      customerName: '',
      customerCode: '',
      issueDate: ''
    });
    this.reportSearchResponse = [];
    this.selectedBillsMap.clear();
    this.totalItems = 0;
  }

  searchedData(pageNo: number) {
    this.searched = false;
    if (this.reportSearchForm.invalid) {
      this.searched = true;
      return;
    }
    this.isSearching = true;

    this.reportService.getReportForSearch(
      this.reportSearchForm.value,
      pageNo,
      this.pageSize
    ).pipe(
      finalize(() => (this.isSearching = false))
    ).subscribe({
      next: (data) => {
        this.reportSearchResponse = data || [];
        if (this.reportSearchResponse.length > 0) {
          this.totalItems = data[0].totalItems;
        } else {
          this.totalItems = 0;
        }
        this.pageNo = pageNo;
      },
      error: (err) => {
        this.notificationService.excpetionHandle(err);
      }
    });
  }

  getTotal() {
    if (this.reportSearchResponse.length > 0) {
      this.totalItems = this.reportSearchResponse[0].totalItems;
      return this.reportSearchResponse[0].totalItems;
    }
    this.totalItems = 0;
    return 0;
  }

  getNextPage(pageNo: number) {
    this.searchedData(pageNo);
  }

  toggleMenuOptions(index: number): void {
    this.toggleMenuIndex = this.toggleMenuIndex === index ? null : index;
  }

  addNewBill() {
    this.router.navigate(['/main/addEditBill', 'null', 'null']);
  }

  addNewBillExcelView() {
    this.router.navigate(['/main/addEditBillExcelView', 'null', 'null']);
  }

  // =========================================================
  // MODE 1: CHECKBOX SELECTION HELPERS
  // =========================================================
  private getBillKey(item: any): string {
    return `${item.reportId}_${item.customerId}`;
  }

  isBillSelected(item: any): boolean {
    return this.selectedBillsMap.has(this.getBillKey(item));
  }

  toggleBillSelection(item: any, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const key = this.getBillKey(item);
    if (checked) {
      this.selectedBillsMap.set(key, item);
    } else {
      this.selectedBillsMap.delete(key);
    }
  }

  get isAllCurrentPageSelected(): boolean {
    if (this.reportSearchResponse.length === 0) return false;
    return this.reportSearchResponse.every(item => this.isBillSelected(item));
  }

  toggleSelectAllCurrentPage(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    for (const item of this.reportSearchResponse) {
      const key = this.getBillKey(item);
      if (checked) {
        this.selectedBillsMap.set(key, item);
      } else {
        this.selectedBillsMap.delete(key);
      }
    }
  }

  clearSelection(): void {
    this.selectedBillsMap.clear();
  }

  get selectedCount(): number {
    return this.selectedBillsMap.size;
  }

  // =========================================================
  // GROUPING & SUMMARY HELPERS
  // =========================================================
  private groupReportDataByReportId(flatData: ReportData[]): ReportData[][] {
    const groupedMap = new Map<string, ReportData[]>();
    for (const row of flatData) {
      const key = String(row.reportId);
      if (!groupedMap.has(key)) {
        groupedMap.set(key, []);
      }
      groupedMap.get(key)!.push(row);
    }
    return Array.from(groupedMap.values());
  }

  private getInvoiceTotalQty(items: ReportData[]): number {
    return items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  }

  private getInvoiceTotalBonus(items: ReportData[]): number {
    return items.reduce((sum, item) => sum + (Number(item.bonus) || 0), 0);
  }

  private getInvoiceGrandTotal(items: ReportData[]): number {
    if (items.length > 0 && items[0].totalPrice != null) {
      return Number(items[0].totalPrice);
    }
    return items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  }

  // =========================================================
  // MODE 1 EXECUTION: BULK PRINT / PDF FROM SELECTED ROWS
  // =========================================================
  private fetchSelectedInvoices(onReady: (invoices: ReportData[][]) => void): void {
    if (this.selectedBillsMap.size === 0) {
      this.notificationService.warning('Please select at least one bill.', 'No Bill Selected');
      return;
    }

    this.isBulkProcessing = true;
    this.bulkProgressText = 'Fetching bills...';
    const selectedBills = Array.from(this.selectedBillsMap.values());

    const requests = selectedBills.map((bill: any) =>
      this.reportService.getReportData(bill.reportId, bill.customerId)
    );

    forkJoin(requests).subscribe({
      next: (responses: any[]) => {
        const validInvoices = responses.filter(res => res && res.length > 0);
        if (validInvoices.length === 0) {
          this.isBulkProcessing = false;
          this.bulkProgressText = '';
          this.notificationService.warning('No bill details found.', 'Empty Records');
          return;
        }
        onReady(validInvoices);
      },
      error: (err) => {
        this.isBulkProcessing = false;
        this.bulkProgressText = '';
        this.notificationService.excpetionHandle(err);
      }
    });
  }

  bulkPrint(): void {
    this.fetchSelectedInvoices((invoices) => {
      this.printInvoicesInIsolatedFrame(invoices);
    });
  }

  bulkDownloadPDF(): void {
    this.fetchSelectedInvoices(async (invoices) => {
      const today = new Date().toISOString().slice(0, 10);
      await this.generateSequentialBulkPdf(invoices, `Selected_Invoices_${today}`);
    });
  }

  // =========================================================
  // MODE 2 EXECUTION: BULK PRINT / PDF BY ISSUE DATE
  // =========================================================
  openBulkDateModal(): void {
    const existingSearchDate = this.reportSearchForm.controls['issueDate'].value;
    this.bulkIssueDate = existingSearchDate || new Date().toISOString().slice(0, 10);
    this.isDateModalOpen = true;
  }

  closeBulkDateModal(): void {
    if (!this.isBulkProcessing) {
      this.isDateModalOpen = false;
    }
  }

  private fetchInvoicesByIssueDate(onReady: (invoices: ReportData[][]) => void): void {
    if (!this.bulkIssueDate) {
      this.notificationService.warning('Please select an Issue Date first.', 'Date Required');
      return;
    }

    this.isBulkProcessing = true;
    this.bulkProgressText = 'Loading date bills...';

    this.reportService.getReportDataWithIssueDate(this.bulkIssueDate).subscribe({
      next: (flatData: ReportData[]) => {
        if (!flatData || flatData.length === 0) {
          this.isBulkProcessing = false;
          this.bulkProgressText = '';
          this.notificationService.warning(
            `No bills found for issue date ${this.bulkIssueDate}.`,
            'No Records Found'
          );
          return;
        }

        const groupedInvoices = this.groupReportDataByReportId(flatData);
        this.isDateModalOpen = false;
        onReady(groupedInvoices);
      },
      error: (err) => {
        this.isBulkProcessing = false;
        this.bulkProgressText = '';
        this.notificationService.excpetionHandle(err);
      }
    });
  }

  bulkPrintByDate(): void {
    this.fetchInvoicesByIssueDate((invoices) => {
      this.printInvoicesInIsolatedFrame(invoices);
    });
  }

  bulkDownloadPdfByDate(): void {
    this.fetchInvoicesByIssueDate(async (invoices) => {
      await this.generateSequentialBulkPdf(invoices, `Invoices_${this.bulkIssueDate}`);
    });
  }

  // =========================================================
  // IDENTICAL STYLES & PAGINATION AS ViewBillComponent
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
      .k { color: #475569; display: inline-block; width: 104px; }
      .items-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      .items-table th { background: #0f172a; color: #fff; font-weight: 600; font-size: 11px; padding: 5px 5px; border: 1px solid #0f172a; text-align: left; white-space: nowrap; }
      .items-table td { padding: 4.5px 5px; border: 1px solid #cbd5e1; font-size: 11.5px; line-height: 1.3; color: #1e293b; }
      .items-table tbody tr:nth-child(even) { background: #f8fafc; }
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

  private buildSingleInvoicePaginatedHtml(items: ReportData[], isLastInvoiceInBatch: boolean): string {
    const first = items[0];
    const totalQty = this.getInvoiceTotalQty(items);
    const totalBonus = this.getInvoiceTotalBonus(items);
    const grandTotal = this.getInvoiceGrandTotal(items);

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
          <div class="t-row"><span>Total Qty / Bonus:</span><span>${totalQty} + ${totalBonus}</span></div>
          <div class="t-row grand"><span>Grand Total (PKR):</span><span>${fmtNum(grandTotal)}</span></div>
        </div>
      </div>
      <div class="sigs">
        <div class="sig"><div class="line"></div>Customer Signature & Stamp</div>
        <div class="sig"><div class="line"></div>Authorized Signature (S.A Traders)</div>
      </div>
    `;

    const allRowsHtml = items.map((r, rIdx) => `
      <tr>
        <td class="tc muted">${rIdx + 1}</td>
        <td>${esc(r.companyName)}</td>
        <td class="bold">${esc(r.productName)}</td>
        <td class="tc">${esc(r.pack)}</td>
        <td class="tc bold">${r.quantity ?? ''}</td>
        <td class="tc">${r.bonus || '-'}</td>
        <td class="tr">${fmtNum(r.retailPrize)}</td>
        <td class="tr">${fmtNum(r.retail_Net)}</td>
        <td class="tc">${r.discount ?? 0}%</td>
        <td class="tr bold">${fmtNum(r.amount)}</td>
      </tr>
    `).join('');

    // Measure exact rendered heights in an offscreen A4 container matching print CSS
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
              <th>Company</th>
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
              <td colspan="4" class="tr bold">Total Units:</td>
              <td class="tc bold">${totalQty}</td>
              <td class="tc bold">${totalBonus || '-'}</td>
              <td colspan="3" class="tr bold">Sub Total:</td>
              <td class="tr bold">${fmtNum(grandTotal)}</td>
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

    // A4 inner height = 276.5mm ≈ 1045px (1040px safe printable area)
    const maxSinglePageHeight = 1040;
    const totalRowsH = rowHeights.reduce((sum, h) => sum + h, 0);
    const singlePageTotalH = firstHeaderH + theadH + totalRowsH + tfootH + summaryH;

    let chunks: BillPageChunk[] = [];

    // Fast path: if entire bill (e.g., 20–25 rows) fits on 1 page, keep it on 1 page without page footer
    if (singlePageTotalH <= maxSinglePageHeight) {
      chunks = [
        {
          rows: items,
          startIdx: 0,
          isFirst: true,
          includeSummary: true
        }
      ];
    } else {
      // Multi-page path: reserve 24px at bottom of each page for "Page X of Y"
      const footerBarH = 24;
      const maxMultiPageHeight = maxSinglePageHeight - footerBarH;

      let currentRows: ReportData[] = [];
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

      // Ensure Sub Total + Grand Total + Signatures never clip at the bottom of the last page
      if (usedHeight + tfootH + summaryH <= maxMultiPageHeight) {
        chunks.push({ rows: currentRows, startIdx: currentStartIdx, isFirst, includeSummary: true });
      } else {
        chunks.push({ rows: currentRows, startIdx: currentStartIdx, isFirst, includeSummary: false });
        chunks.push({ rows: [], startIdx: items.length, isFirst: false, includeSummary: true });
      }
    }

    const totalPages = chunks.length;

    return chunks.map((chunk, idx) => {
      const isLastPageOfInvoice = idx === totalPages - 1;
      const isLastOverall = isLastInvoiceInBatch && isLastPageOfInvoice;
      const topHtml = chunk.isFirst ? firstHeaderHtml : contHeaderHtml;

      const rowsHtml = chunk.rows.map((r, rIdx) => `
        <tr>
          <td class="tc muted">${chunk.startIdx + rIdx + 1}</td>
          <td>${esc(r.companyName)}</td>
          <td class="bold">${esc(r.productName)}</td>
          <td class="tc">${esc(r.pack)}</td>
          <td class="tc bold">${r.quantity ?? ''}</td>
          <td class="tc">${r.bonus || '-'}</td>
          <td class="tr">${fmtNum(r.retailPrize)}</td>
          <td class="tr">${fmtNum(r.retail_Net)}</td>
          <td class="tc">${r.discount ?? 0}%</td>
          <td class="tr bold">${fmtNum(r.amount)}</td>
        </tr>
      `).join('');

      const tfootHtml = chunk.includeSummary
        ? `
          <tfoot>
            <tr class="sum-row">
              <td colspan="4" class="tr bold">Total Units:</td>
              <td class="tc bold">${totalQty}</td>
              <td class="tc bold">${totalBonus || '-'}</td>
              <td colspan="3" class="tr bold">Sub Total:</td>
              <td class="tr bold">${fmtNum(grandTotal)}</td>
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
                    <th>Company</th>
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

  // =========================================================
  // ISOLATED IFRAME BULK PRINT (Same layout as ViewBillComponent)
  // =========================================================
  private printInvoicesInIsolatedFrame(invoices: ReportData[][]): void {
    try {
      const allInvoicesHtml = invoices
        .map((items, idx) => this.buildSingleInvoicePaginatedHtml(items, idx === invoices.length - 1))
        .join('');

      const existingFrame = document.getElementById('bulkPrintIframe');
      if (existingFrame) {
        existingFrame.remove();
      }

      const iframe = document.createElement('iframe');
      iframe.id = 'bulkPrintIframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) return;

      doc.open();
      doc.write(`<!DOCTYPE html><html><head><title></title><style>${this.getInvoiceStyles()}</style></head><body>${allInvoicesHtml}</body></html>`);
      doc.close();

      setTimeout(() => {
        this.isBulkProcessing = false;
        this.bulkProgressText = '';
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      }, 150);
    } finally {
      this.isBulkProcessing = false;
      this.bulkProgressText = '';
    }
  }

  // =========================================================
  // SEQUENTIAL BULK PDF GENERATOR (Same layout & quality as ViewBillComponent)
  // =========================================================
  private async generateSequentialBulkPdf(invoices: ReportData[][], filePrefix: string): Promise<void> {
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '0';
    document.body.appendChild(host);

    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      let pdfPageCount = 0;

      for (let invIdx = 0; invIdx < invoices.length; invIdx++) {
        this.bulkProgressText = `PDF ${invIdx + 1} / ${invoices.length}...`;
        this.cdr.detectChanges();

        await new Promise(resolve => setTimeout(resolve, 20));

        const singleInvoicePagesHtml = this.buildSingleInvoicePaginatedHtml(
          invoices[invIdx],
          invIdx === invoices.length - 1
        );
        host.innerHTML = `<style>${this.getInvoiceStyles()}</style>${singleInvoicePagesHtml}`;

        const sheets = Array.from(host.querySelectorAll('.a4-sheet')) as HTMLElement[];

        for (let pIdx = 0; pIdx < sheets.length; pIdx++) {
          const canvas = await html2canvas(sheets[pIdx], {
            scale: 1.75,
            useCORS: true,
            backgroundColor: '#ffffff',
            logging: false
          });

          const imgData = canvas.toDataURL('image/jpeg', 0.94);
          if (pdfPageCount > 0) {
            pdf.addPage();
          }
          pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
          pdfPageCount++;

          canvas.width = 0;
          canvas.height = 0;
        }

        host.innerHTML = '';
      }

      pdf.save(`${filePrefix}.pdf`);
    } finally {
      host.remove();
      this.isBulkProcessing = false;
      this.bulkProgressText = '';
      this.cdr.detectChanges();
    }
  }
  // Add this property near pageNo / totalItems:
  jumpPageInput: number | null = null;

  // Add these pagination getters & jump method:
  get totalPages(): number {
    if (this.totalItems <= 0) return 1;
    return Math.ceil(this.totalItems / this.pageSize);
  }

  get visiblePages(): (number | '...')[] {
    const total = this.totalPages;
    const current = this.pageNo;

    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }

    if (current <= 4) {
      return [1, 2, 3, 4, 5, '...', total];
    }

    if (current >= total - 3) {
      return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
    }

    return [1, '...', current - 1, current, current + 1, '...', total];
  }

  jumpToPage(): void {
    if (this.jumpPageInput == null) return;
    const target = Math.min(Math.max(1, Math.floor(Number(this.jumpPageInput))), this.totalPages);
    this.jumpPageInput = target;
    if (target !== this.pageNo) {
      this.getNextPage(target);
    }
  }
}
