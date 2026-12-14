import { Component, ElementRef, HostListener, OnInit, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { ProductService } from '../../Services/product.service';
import { ValidationPatterns } from '../../Model/ValidationPatters';
import { Company, Customer, Product } from '../../Model/product';
import { StorageService } from '../../Services/storage.service';
import { NotificationService } from '../../Services/notification.service';
import { ReportService } from '../../Services/report.service';
import { ActivatedRoute, Router } from '@angular/router';
import { NgSelectComponent } from '@ng-select/ng-select';

export interface BillingGridRow {
  reportDataId: string;
  companyId: any;
  companyName: string;
  productId: any;
  productName: string;
  pack: string;
  quantity: number | null;
  retailPrize: number | string;
  purchasePrize: number | string;
  retail_Net: number | string;
  discount: number;
  bonus: number | null;
  amount: number;
  profit: number;
}

@Component({
  selector: 'app-add-edit-bill-excel-view',
  templateUrl: './add-edit-bill-excel-view.component.html',
  styleUrl: './add-edit-bill-excel-view.component.css'
})
export class AddEditBillExcelViewComponent implements OnInit {
  readonly INITIAL_ROW_COUNT = 10;

  isSubmitting: boolean = false;
  isUpdate: boolean = false;
  isProductCanvasOpen: boolean = false;
  isClearModalOpen: boolean = false;
  productSearchText: string = '';
  highlightedProductIndex: number = 0;
  activeRowIndex: number = 0;

  submitted = false;
  gridSubmitted = false;

  customerForm!: FormGroup;

  customerResponse: Customer[] = [];
  productResponse: Product[] = [];
  companyResponse: Company[] = [];
  productDdlResponse: Product[] = [];
  gridRows: BillingGridRow[] = [];

  @ViewChild('productSearchInput') productSearchInput!: ElementRef;
  @ViewChildren('productItemBtn') productItemButtons!: QueryList<ElementRef>;
  @ViewChildren('companySelect') companySelects!: QueryList<NgSelectComponent>;
  @ViewChildren('qtyCellInput') qtyCellInputs!: QueryList<ElementRef>;
  @ViewChildren('discountCellInput') discountCellInputs!: QueryList<ElementRef>;
  @ViewChildren('bonusCellInput') bonusCellInputs!: QueryList<ElementRef>;

  constructor(
    private formBuilder: FormBuilder,
    private productService: ProductService,
    private storageService: StorageService,
    private notificationService: NotificationService,
    private reportService: ReportService,
    private router: Router,
    private route: ActivatedRoute
  ) { }

  @HostListener('document:keydown.escape')
  onEscapeKey() {
    if (this.isClearModalOpen) {
      this.closeClearConfirmModal();
    } else if (this.isProductCanvasOpen) {
      this.closeProductCanvas();
    }
  }

  ngOnInit() {
    this.customerForm = this.formBuilder.group({
      reportId: new FormControl(''),
      customerId: new FormControl(null, Validators.required),
      customerCode: new FormControl('', Validators.compose([Validators.maxLength(100), Validators.required, Validators.pattern(ValidationPatterns.string)])),
      customerName: new FormControl('', Validators.compose([Validators.maxLength(100), Validators.required, Validators.pattern(ValidationPatterns.string)])),
      customerAddress: new FormControl('', Validators.compose([Validators.maxLength(250), Validators.required, Validators.pattern(ValidationPatterns.string)])),
    });

    this.gridRows = this.createInitialRows();

    this.route.paramMap.subscribe(params => {
      const reportId = params.get('reportId');
      const customerId = params.get('customerId');

      if (reportId && reportId !== '' && reportId !== 'null') {
        this.reportService.getEditReportData(reportId, customerId).subscribe({
          next: (data: any) => {
            const loadedRows: BillingGridRow[] = (data.reportData || []).map((item: any) => {
              const mapped: BillingGridRow = {
                reportDataId: item.reportDataId || '',
                companyId: item.companyId,
                companyName: item.companyName || this.getCompanyNameById(item.companyId),
                productId: item.productId,
                productName: item.productName || this.getProductNameById(item.productId),
                pack: item.pack || '',
                quantity: Number(item.quantity) || 0,
                retailPrize: Number(item.retailPrize) || 0,
                purchasePrize: Number(item.purchasePrize) || 0,
                retail_Net: Number(item.retail_Net) || 0,
                discount: Math.max(0, Math.min(100, Number(item.discount) || 0)),
                bonus: item.bonus != null ? Number(item.bonus) : null,
                amount: Number(item.amount) || 0,
                profit: Number(item.profit) || 0
              };
              this.recalculateRow(mapped);
              return mapped;
            });

            while (loadedRows.length < this.INITIAL_ROW_COUNT) {
              loadedRows.push(this.createBlankRow());
            }
            this.gridRows = loadedRows;
            this.ensureTrailingBlankRow();

            this.customerForm.controls['reportId'].setValue(reportId);
            this.customerForm.controls['customerId'].setValue(customerId);
            this.customerForm.controls['customerCode'].setValue(data.customerCode);
            this.customerForm.controls['customerName'].setValue(data.customerName);
            this.customerForm.controls['customerAddress'].setValue(data.customerAddress);

            this.customerForm.controls['customerCode'].disable();
            this.customerForm.controls['customerName'].disable();
            this.customerForm.controls['customerAddress'].disable();
            this.isUpdate = true;
          },
          error: (err: any) => {
            this.notificationService.excpetionHandle(err);
          }
        });
      }
    });

    this.getAllCustomer();
    this.getAllCompany();
    this.getAllProducts();
  }

  private createBlankRow(): BillingGridRow {
    return {
      reportDataId: '',
      companyId: null,
      companyName: '',
      productId: null,
      productName: '',
      pack: '',
      quantity: null,
      retailPrize: '',
      purchasePrize: '',
      retail_Net: '',
      discount: 0,
      bonus: null,
      amount: 0,
      profit: 0
    };
  }

  private createInitialRows(count: number = this.INITIAL_ROW_COUNT): BillingGridRow[] {
    return Array.from({ length: count }, () => this.createBlankRow());
  }

  private round2(num: number): number {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  isRowStarted(row: BillingGridRow): boolean {
    return !!(row.companyId || row.productId || (row.quantity && row.quantity > 0));
  }

  private ensureTrailingBlankRow() {
    const len = this.gridRows.length;
    if (len === 0) {
      this.gridRows = this.createInitialRows();
      return;
    }

    const lastRow = this.gridRows[len - 1];
    const secondLastRow = len >= 2 ? this.gridRows[len - 2] : null;

    if (this.isRowStarted(lastRow) || (secondLastRow && this.isRowStarted(secondLastRow))) {
      this.gridRows.push(this.createBlankRow());
    }
  }

  /**
   * Immediately validates discount input as the user types.
   * Clamps values > 100 to 100 and notifies the user right away.
   */
  onDiscountInput(row: BillingGridRow, event: Event) {
    const input = event.target as HTMLInputElement;

    if (input.value === '') {
      row.discount = 0;
      this.recalculateRow(row);
      return;
    }

    let val = Number(input.value);
    if (isNaN(val)) {
      val = 0;
    }

    if (val > 100) {
      this.notificationService.warning(
        'Discount cannot exceed 100%. Automatically set to 100%.',
        'Invalid Discount'
      );
      val = 100;
      input.value = '100';
    } else if (val < 0) {
      this.notificationService.warning(
        'Discount cannot be negative. Automatically set to 0%.',
        'Invalid Discount'
      );
      val = 0;
      input.value = '0';
    }

    row.discount = val;
    this.recalculateRow(row);
  }

  recalculateRow(row: BillingGridRow) {
    const qty = Number(row.quantity) || 0;
    const bonus = Number(row.bonus) || 0;
    const retailNet = Number(row.retail_Net) || 0;
    const purchasePrize = Number(row.purchasePrize) || 0;
    const rawDiscount = Number(row.discount) || 0;
    const discount = Math.max(0, Math.min(100, rawDiscount));

    row.discount = discount;
    const netUnitRate = retailNet * (1 - discount / 100);
    row.amount = this.round2(qty * netUnitRate);
    const totalCost = (qty + bonus) * purchasePrize;
    row.profit = this.round2(row.amount - totalCost);

    this.ensureTrailingBlankRow();
  }

  /* Live Sheet Summary Getters */
  get validItemCount(): number {
    return this.gridRows.filter(r => r.productId && (Number(r.quantity) || 0) > 0).length;
  }

  get totalQuantity(): number {
    return this.gridRows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
  }

  get subTotalBeforeDiscount(): number {
    const total = this.gridRows.reduce((sum, r) => {
      return sum + ((Number(r.quantity) || 0) * (Number(r.retail_Net) || 0));
    }, 0);
    return this.round2(total);
  }

  get grandTotal(): number {
    const total = this.gridRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return this.round2(total);
  }

  get totalDiscountAmount(): number {
    return this.round2(Math.max(0, this.subTotalBeforeDiscount - this.grandTotal));
  }

  get totalProfit(): number {
    const total = this.gridRows.reduce((sum, r) => sum + (Number(r.profit) || 0), 0);
    return this.round2(total);
  }

  get activeCompanyName(): string {
    const row = this.gridRows[this.activeRowIndex];
    if (!row || !row.companyId) return '';
    return row.companyName || this.getCompanyNameById(row.companyId);
  }

  /* Grid Row Management */
  removeGridRow(index: number) {
    this.gridRows.splice(index, 1);

    while (this.gridRows.length < this.INITIAL_ROW_COUNT) {
      this.gridRows.push(this.createBlankRow());
    }
    this.ensureTrailingBlankRow();

    if (this.activeRowIndex >= this.gridRows.length) {
      this.activeRowIndex = this.gridRows.length - 1;
    }
  }

  onRowCompanyChange(rowIndex: number, event: any) {
    this.activeRowIndex = rowIndex;
    const row = this.gridRows[rowIndex];
    if (!event || !row) return;

    row.companyName = event.companyName;
    row.productId = null;
    row.productName = '';
    row.pack = '';
    row.retailPrize = '';
    row.purchasePrize = '';
    row.retail_Net = '';
    row.amount = 0;
    row.profit = 0;

    this.ensureTrailingBlankRow();

    this.productDdlResponse = this.productResponse.filter(item => item.companyId == event.companyId);
    this.openProductCanvasForRow(rowIndex, false);

    setTimeout(() => {
      this.productSearchInput?.nativeElement?.focus();
    }, 80);
  }

  getRowProductDisplay(row: BillingGridRow): string {
    if (!row.productId) return '';
    const found = this.productResponse.find(p => p.productId == row.productId);
    return found ? (found.productNamePack || found.productName) : row.productName;
  }

  /* Left Offcanvas Integration */
  get filteredProducts(): Product[] {
    if (!this.productSearchText.trim()) {
      return this.productDdlResponse;
    }
    const term = this.productSearchText.toLowerCase();
    return this.productDdlResponse.filter(item =>
      (item.productNamePack || item.productName || '').toLowerCase().includes(term)
    );
  }

  openProductCanvasForRow(rowIndex: number, preserveSearch: boolean = false) {
    this.activeRowIndex = rowIndex;
    const row = this.gridRows[rowIndex];

    if (!row.companyId) {
      this.notificationService.warning('Please select Company Name first', 'Company Required');
      return;
    }

    this.productDdlResponse = this.productResponse.filter(item => item.companyId == row.companyId);

    if (!preserveSearch) {
      this.productSearchText = '';
    }

    const existingIndex = this.filteredProducts.findIndex(p => p.productId == row.productId);
    this.highlightedProductIndex = existingIndex >= 0 ? existingIndex : 0;

    this.isProductCanvasOpen = true;
    this.scrollToHighlightedProduct();
  }

  onRowProductInput(rowIndex: number, event: Event) {
    this.activeRowIndex = rowIndex;
    const value = (event.target as HTMLInputElement).value;
    this.productSearchText = value;
    this.highlightedProductIndex = 0;

    const row = this.gridRows[rowIndex];
    if (row.productId) {
      row.productId = null;
      row.productName = '';
    }

    if (!this.isProductCanvasOpen) {
      this.openProductCanvasForRow(rowIndex, true);
    }
  }

  onProductSearchChange() {
    this.highlightedProductIndex = 0;
  }

  onProductKeyDown(event: KeyboardEvent) {
    const list = this.filteredProducts;

    if (!this.isProductCanvasOpen) {
      if (event.key === 'ArrowDown' || event.key === 'Enter') {
        event.preventDefault();
        this.openProductCanvasForRow(this.activeRowIndex, false);
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (list.length > 0) {
        this.highlightedProductIndex = (this.highlightedProductIndex + 1) % list.length;
        this.scrollToHighlightedProduct();
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.length > 0) {
        this.highlightedProductIndex = (this.highlightedProductIndex - 1 + list.length) % list.length;
        this.scrollToHighlightedProduct();
      }
    } else if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) {
      if (list.length > 0 && this.highlightedProductIndex >= 0 && this.highlightedProductIndex < list.length) {
        event.preventDefault();
        this.selectProductFromCanvas(list[this.highlightedProductIndex]);
      } else {
        this.closeProductCanvas();
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.closeProductCanvas();
    }
  }

  private scrollToHighlightedProduct() {
    setTimeout(() => {
      const items = this.productItemButtons?.toArray();
      if (items && items[this.highlightedProductIndex]) {
        items[this.highlightedProductIndex].nativeElement.scrollIntoView({
          block: 'nearest',
          behavior: 'smooth'
        });
      }
    }, 0);
  }

  closeProductCanvas() {
    this.isProductCanvasOpen = false;
  }

  selectProductFromCanvas(product: Product) {
    const isDuplicate = this.gridRows.some(
      (r, idx) => r.productId == product.productId && idx !== this.activeRowIndex
    );

    if (isDuplicate) {
      this.notificationService.warning('This product is already in the bill', 'Duplicate Product');
      return;
    }

    const row = this.gridRows[this.activeRowIndex];
    row.productId = product.productId;
    row.productName = product.productName;
    row.retailPrize = product.retailPrize;
    row.purchasePrize = product.purchasePrize;
    row.pack = product.pack;
    row.retail_Net = product.retail_Net;
    if (!row.quantity) {
      row.quantity = 1;
    }
    this.recalculateRow(row);

    this.isProductCanvasOpen = false;
    this.focusRowField(this.activeRowIndex, 'qty');
  }

  focusRowField(rowIndex: number, field: 'qty' | 'discount' | 'bonus') {
    setTimeout(() => {
      const map = {
        qty: this.qtyCellInputs?.toArray(),
        discount: this.discountCellInputs?.toArray(),
        bonus: this.bonusCellInputs?.toArray()
      };
      const target = map[field]?.[rowIndex]?.nativeElement;
      if (target) {
        target.focus();
        target.select();
      }
    }, 30);
  }

  onBonusEnter(rowIndex: number) {
    this.ensureTrailingBlankRow();

    setTimeout(() => {
      const selects = this.companySelects?.toArray();
      if (selects && selects[rowIndex + 1]) {
        this.activeRowIndex = rowIndex + 1;
        selects[rowIndex + 1].focus();
        selects[rowIndex + 1].open();
      }
    }, 30);
  }

  /* Data Loaders */
  getAllCustomer() {
    this.customerResponse = [];
    if (this.storageService.hasDataCustomer()) {
      this.customerResponse = this.storageService.getDataCustomer();
    } else {
      this.productService.getAllCustomer().subscribe({
        next: (data: any) => this.customerResponse = data,
        error: (err: any) => this.notificationService.excpetionHandle(err)
      });
    }
  }

  getAllCompany() {
    this.companyResponse = [];
    if (this.storageService.hasDataCompany()) {
      this.companyResponse = this.storageService.getDataCompany();
    } else {
      this.productService.getAllCompany().subscribe({
        next: (data: any) => this.companyResponse = data,
        error: (err: any) => this.notificationService.excpetionHandle(err)
      });
    }
  }

  getAllProducts() {
    this.productResponse = [];
    if (this.storageService.hasDataProduct()) {
      this.productResponse = this.storageService.getDataProduct().map((item: Product) => ({
        ...item,
        productNamePack: item.productName + ' ' + item.pack
      }));
    } else {
      this.productService.getAllProduct().subscribe({
        next: (data: any) => {
          this.productResponse = data.map((item: Product) => ({
            ...item,
            productNamePack: item.productName + ' ' + item.pack
          }));
          this.storageService.setDataProduct(this.productResponse);
        },
        error: (err: any) => this.notificationService.excpetionHandle(err)
      });
    }
  }

  /* Save & Clear Confirmation Modal */
  save() {
    this.submitted = true;
    this.gridSubmitted = true;

    const activeRows = this.gridRows.filter(row => this.isRowStarted(row));

    if (activeRows.length < 1) {
      this.notificationService.warning('Please add at least one product row', 'Product Required');
      return;
    }

    const hasInvalidRow = activeRows.some(r =>
      !r.companyId ||
      !r.productId ||
      !r.pack ||
      !r.quantity || Number(r.quantity) < 1 ||
      r.retailPrize === '' || r.retailPrize === null ||
      r.purchasePrize === '' || r.purchasePrize === null ||
      r.retail_Net === '' || r.retail_Net === null ||
      Number(r.discount) < 0 || Number(r.discount) > 100
    );

    if (hasInvalidRow) {
      this.notificationService.warning('Please complete all highlighted cells in the product grid', 'Incomplete Row');
      return;
    }

    if (this.customerForm.invalid) {
      return;
    }

    this.isSubmitting = true;
    let totalPrice = 0;
    let totalProfit = 0;

    const reportData = activeRows.map(item => {
      this.recalculateRow(item);
      totalPrice += item.amount;
      totalProfit += item.profit;

      return {
        reportDataId: item.reportDataId,
        companyId: item.companyId,
        productId: item.productId,
        productName: item.productName || this.getProductNameById(item.productId),
        companyName: item.companyName || this.getCompanyNameById(item.companyId),
        pack: item.pack,
        retailPrize: Number(item.retailPrize) || 0,
        purchasePrize: Number(item.purchasePrize) || 0,
        retail_Net: Number(item.retail_Net) || 0,
        discount: Number(item.discount) || 0,
        quantity: Number(item.quantity) || 0,
        bonus: item.bonus != null && item.bonus !== ('' as any) ? Number(item.bonus) : null,
        amount: Number(item.amount) || 0,
        profit: Number(item.profit) || 0
      };
    });

    const report = {
      reportId: this.customerForm.controls['reportId'].value,
      customerId: this.customerForm.controls['customerId'].getRawValue(),
      totalPrice: this.round2(totalPrice),
      profit: this.round2(totalProfit),
      reportData: reportData
    };

    if (this.isUpdate) {
      this.reportService.updateReport(report).subscribe({
        next: (data: any) => {
          if (data.statusCode == 200) {
            this.clearAllForm();
            this.notificationService.success('Bill Updated Successfully', 'Bill Updated');
            this.isSubmitting = false;
          }
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
          this.isSubmitting = false;
        }
      });
    } else {
      this.reportService.addReport(report).subscribe({
        next: () => {
          this.clearAllForm();
          this.notificationService.success('Bill Added Successfully', 'Bill');
          this.isSubmitting = false;
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
          this.isSubmitting = false;
        }
      });
    }
  }

  openClearConfirmModal() {
    this.isClearModalOpen = true;
  }

  closeClearConfirmModal() {
    this.isClearModalOpen = false;
  }

  confirmClearSheet() {
    this.clearAllForm();
    this.isClearModalOpen = false;
  }

  clearAllForm() {
    this.customerForm.controls['customerCode'].enable();
    this.customerForm.controls['customerName'].enable();
    this.customerForm.controls['customerAddress'].enable();

    this.customerForm.reset({
      reportId: '',
      customerId: null,
      customerCode: '',
      customerName: '',
      customerAddress: ''
    });

    this.gridRows = this.createInitialRows();
    this.activeRowIndex = 0;
    this.submitted = false;
    this.gridSubmitted = false;
    this.isUpdate = false;
    this.isClearModalOpen = false;
  }

  onChangeCustomer(event: any) {
    if (event) {
      this.customerForm.controls['customerCode'].setValue(event.customerCode);
      this.customerForm.controls['customerName'].setValue(event.customerName);
      this.customerForm.controls['customerAddress'].setValue(event.customerAddress);
      this.customerForm.controls['customerCode'].disable();
      this.customerForm.controls['customerName'].disable();
      this.customerForm.controls['customerAddress'].disable();
    }
  }

  getCompanyNameById(companyId: string) {
    const company = this.companyResponse.find(item => item.companyId == companyId);
    return company ? company.companyName : '';
  }

  getProductNameById(productId: string) {
    const product = this.productResponse.find(item => item.productId == productId);
    return product ? product.productName : '';
  }
}
