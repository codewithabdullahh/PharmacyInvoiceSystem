import { Component, ElementRef, QueryList, ViewChild, ViewChildren } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import { ProductService } from '../../Services/product.service';
import { ValidationPatterns } from '../../Model/ValidationPatters';
import { Company, Customer, Product } from '../../Model/product';
import { StorageService } from '../../Services/storage.service';
import { NotificationService } from '../../Services/notification.service';
import { ReportService } from '../../Services/report.service';
import { ActivatedRoute, Router } from '@angular/router';

@Component({
  selector: 'app-add-edit-report',
  templateUrl: './add-edit-report.component.html',
  styleUrl: './add-edit-report.component.css'
})
export class AddEditReportComponent {
  isLocalityLoading: boolean = false;
  isBSNEnable: boolean = false;
  isSubmitting: boolean = false;
  isUpdate: boolean = false;
  isProductCanvasOpen: boolean = false;
  productSearchText: string = '';
  highlightedProductIndex: number = 0;

  propertytxt: any = "Add New Property";
  productBtn: any = "Add Product";
  submitted = false;
  productSubmitted = false;

  customerForm!: FormGroup;
  productForm!: FormGroup;

  customerResponse: Customer[] = [];
  productResponse: Product[] = [];
  companyResponse: Company[] = [];
  productDdlResponse: Product[] = [];
  productSave: any[] = [];

  private skipNextFocusOpen: boolean = false;

  @ViewChild('firstInput') firstInput!: ElementRef;
  @ViewChild('nextFieldAfterProduct') nextFieldAfterProduct!: ElementRef;
  @ViewChild('productSearchInput') productSearchInput!: ElementRef;
  @ViewChildren('productItemBtn') productItemButtons!: QueryList<ElementRef>;

  constructor(
    private formBuilder: FormBuilder,
    private productService: ProductService,
    private storageService: StorageService,
    private notificationService: NotificationService,
    private reportService: ReportService,
    private router: Router,
    private route: ActivatedRoute
  ) { }

  ngOnInit() {
    this.customerForm = this.formBuilder.group({
      reportId: new FormControl(''),
      customerId: new FormControl([]),
      customerCode: new FormControl('', Validators.compose([Validators.maxLength(100), Validators.required, Validators.pattern(ValidationPatterns.string)])),
      customerName: new FormControl('', Validators.compose([Validators.maxLength(100), Validators.required, Validators.pattern(ValidationPatterns.string)])),
      customerAddress: new FormControl('', Validators.compose([Validators.maxLength(250), Validators.required, Validators.pattern(ValidationPatterns.string)])),
    });

    this.productForm = this.formBuilder.group({
      index: new FormControl(null),
      reportDataId: new FormControl(''),
      companyId: new FormControl(null, Validators.required),
      productId: new FormControl(null, Validators.required),
      quantity: new FormControl('', Validators.compose([Validators.required, Validators.min(1)])),
      retailPrize: new FormControl('', Validators.compose([Validators.required])),
      purchasePrize: new FormControl('', Validators.compose([Validators.required])),
      pack: new FormControl('', Validators.compose([Validators.maxLength(250), Validators.required])),
      retail_Net: new FormControl('', Validators.compose([Validators.required])),
      discount: new FormControl(0, Validators.compose([Validators.required, Validators.max(100), Validators.min(0)])),
      amount: new FormControl(0),
      profit: new FormControl(0),
      bonus: new FormControl(null),
    });

    this.route.paramMap.subscribe(params => {
      const reportId = params.get('reportId');
      const customerId = params.get('customerId');

      if (reportId && reportId !== '' && reportId !== 'null') {
        this.reportService.getEditReportData(reportId, customerId).subscribe({
          next: (data: any) => {
            this.productSave = data.reportData;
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

  private round2(num: number): number {
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  get filteredProducts(): Product[] {
    if (!this.productSearchText.trim()) {
      return this.productDdlResponse;
    }
    const term = this.productSearchText.toLowerCase();
    return this.productDdlResponse.filter(item =>
      (item.productNamePack || item.productName || '').toLowerCase().includes(term)
    );
  }

  get selectedProductDisplay(): string {
    const selectedId = this.productForm.controls['productId'].value;
    if (!selectedId) return '';
    const found = this.productResponse.find(p => p.productId == selectedId);
    return found ? (found.productNamePack || found.productName) : '';
  }

  openProductCanvas(preserveSearch: boolean = false) {
    if (this.skipNextFocusOpen) {
      this.skipNextFocusOpen = false;
      return;
    }

    const companyId = this.productForm.controls['companyId'].value;
    if (!companyId) {
      this.notificationService.warning('Please select Company Name first', 'Company Required');
      return;
    }

    if (this.productDdlResponse.length === 0) {
      this.productDdlResponse = this.productResponse.filter(item => item.companyId == companyId);
    }

    if (!preserveSearch) {
      this.productSearchText = '';
    }

    const currentId = this.productForm.controls['productId'].value;
    const existingIndex = this.filteredProducts.findIndex(p => p.productId == currentId);
    this.highlightedProductIndex = existingIndex >= 0 ? existingIndex : 0;

    this.isProductCanvasOpen = true;
    this.scrollToHighlightedProduct();
  }

  onProductInputType(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.productSearchText = value;
    this.highlightedProductIndex = 0;

    if (this.productForm.controls['productId'].value) {
      this.productForm.controls['productId'].setValue(null);
    }

    if (!this.isProductCanvasOpen) {
      this.openProductCanvas(true);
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
        this.openProductCanvas(false);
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
    this.productForm.controls['productId'].setValue(product.productId);
    this.onChangeProduct(product);
    this.isProductCanvasOpen = false;

    setTimeout(() => {
      this.nextFieldAfterProduct?.nativeElement?.focus();
    }, 50);
  }

  getAllCustomer() {
    this.customerResponse = [];
    if (this.storageService.hasDataCustomer()) {
      this.customerResponse = this.storageService.getDataCustomer();
    } else {
      this.productService.getAllCustomer().subscribe({
        next: (data: any) => {
          this.customerResponse = data;
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
        }
      });
    }
  }

  getAllCompany() {
    this.companyResponse = [];
    if (this.storageService.hasDataCompany()) {
      this.companyResponse = this.storageService.getDataCompany();
    } else {
      this.productService.getAllCompany().subscribe({
        next: (data: any) => {
          this.companyResponse = data;
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
        }
      });
    }
  }

  getAllProducts() {
    this.productResponse = [];
    if (this.storageService.hasDataProduct()) {
      this.productResponse = this.storageService.getDataProduct();
      this.productResponse = this.productResponse.map(item => {
        item.productNamePack = item.productName + ' ' + item.pack;
        return item;
      });
    } else {
      this.productService.getAllProduct().subscribe({
        next: (data: any) => {
          this.productResponse = data;
          this.productResponse = this.productResponse.map(item => {
            item.productNamePack = item.productName + ' ' + item.pack;
            return item;
          });
          this.storageService.setDataProduct(this.productResponse);
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
        }
      });
    }
  }

  save() {
    if (this.productSave.length < 1) {
      this.notificationService.warning("Please at least add one product", "Product");
      return;
    }
    if (this.customerForm.invalid) {
      this.submitted = true;
      return;
    }

    this.isSubmitting = true;
    let totalPrice = 0;
    let totalProfit = 0;

    for (let i = 0; i < this.productSave.length; i++) {
      const item = this.productSave[i];
      const qty = Number(item.quantity) || 0;
      const bonus = Number(item.bonus) || 0;
      const rNet = Number(item.retail_Net) || 0;
      const pPrice = Number(item.purchasePrize) || 0;
      const disc = Number(item.discount) || 0;

      const itemAmount = item.amount != null
        ? Number(item.amount)
        : this.round2(qty * (rNet * (1 - disc / 100)));

      const itemProfit = item.profit != null
        ? Number(item.profit)
        : this.round2(itemAmount - ((qty + bonus) * pPrice));

      totalPrice += itemAmount;
      totalProfit += itemProfit;
    }

    totalPrice = this.round2(totalPrice);
    totalProfit = this.round2(totalProfit);

    const formData = {
      reportId: this.customerForm.controls['reportId'].value,
      customerId: this.customerForm.controls['customerId'].getRawValue(),
      totalPrice: totalPrice,
      profit: totalProfit
    };

    const reportData = this.productSave.map(item => ({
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
      bonus: item.bonus != null ? Number(item.bonus) : null,
      amount: Number(item.amount) || 0,
      profit: Number(item.profit) || 0
    }));

    const report = {
      ...formData,
      reportData: reportData
    };

    if (this.isUpdate) {
      this.reportService.updateReport(report).subscribe({
        next: (data: any) => {
          if (data.statusCode == 200) {
            this.resetCustomer();
            this.productSave = [];
            this.notificationService.success('Bill Update Succesfully', 'Bill Updated');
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
        next: (data: any) => {
          this.resetCustomer();
          this.productSave = [];
          this.notificationService.success('Bill Add Succesfully', 'Bill');
          this.isSubmitting = false;
        },
        error: (err: any) => {
          this.notificationService.excpetionHandle(err);
          this.isSubmitting = false;
        }
      });
    }
  }

  productSubmit() {
    this.productSubmitted = true;
    if (this.productForm.invalid) {
      return;
    }

    const currentProductId = this.productForm.controls['productId'].value;
    const currentIndex = this.productForm.controls['index'].value;

    for (let i = 0; i < this.productSave.length; i++) {
      if (this.productSave[i].productId == currentProductId && i !== currentIndex) {
        this.notificationService.warning('This product already added', 'Duplicate Product');
        return;
      }
    }

    const quantity = Number(this.productForm.controls['quantity'].getRawValue()) || 0;
    const bonus = Number(this.productForm.controls['bonus'].getRawValue()) || 0;
    const retailNet = Number(this.productForm.controls['retail_Net'].getRawValue()) || 0;
    const purchasePrize = Number(this.productForm.controls['purchasePrize'].getRawValue()) || 0;
    const rawDiscount = Number(this.productForm.controls['discount'].getRawValue()) || 0;
    const discount = Math.max(0, Math.min(100, rawDiscount));

    const netUnitRate = retailNet * (1 - discount / 100);
    const amount = this.round2(quantity * netUnitRate);
    const totalCost = (quantity + bonus) * purchasePrize;
    const profit = this.round2(amount - totalCost);

    this.productForm.controls['discount'].setValue(discount);
    this.productForm.controls['profit'].setValue(profit);
    this.productForm.controls['amount'].setValue(amount);

    const formRaw = this.productForm.getRawValue();
    formRaw.companyName = this.getCompanyNameById(formRaw.companyId);
    formRaw.productName = this.getProductNameById(formRaw.productId);

    if (currentIndex != null) {
      this.productSave[currentIndex] = formRaw;
      this.productForm.controls['index'].setValue(null);
    } else {
      this.productSave.push(formRaw);
    }

    this.productSubmitted = false;
    this.resetProduct();
    this.firstInput.nativeElement.focus();
  }

  resetProduct() {
    this.productBtn = 'Add Product';
    this.productForm.controls['companyId'].setValue(null);
    this.productForm.controls['productId'].setValue(null);
    this.productForm.controls['retailPrize'].setValue('');
    this.productForm.controls['purchasePrize'].setValue('');
    this.productForm.controls['pack'].setValue('');
    this.productForm.controls['retail_Net'].setValue('');
    this.productForm.controls['amount'].setValue('');
    this.productForm.controls['quantity'].setValue('');
    this.productForm.controls['discount'].setValue(0);
    this.productForm.controls['bonus'].setValue(null);
    this.productDdlResponse = [];
    this.productSearchText = '';
    this.highlightedProductIndex = 0;
  }

  resetCustomer() {
    this.customerForm.controls['customerCode'].enable();
    this.customerForm.controls['customerName'].enable();
    this.customerForm.controls['customerAddress'].enable();

    this.customerForm.controls['customerId'].setValue([]);
    this.customerForm.controls['customerCode'].setValue('');
    this.customerForm.controls['customerAddress'].setValue('');
    this.customerForm.controls['customerName'].setValue('');
    this.isUpdate = false;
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

  onChangeCompany(event: any) {
    if (event) {
      this.productDdlResponse = this.productResponse.filter(item => item.companyId == event.companyId);

      this.productForm.controls['productId'].setValue(null);
      this.productForm.controls['retailPrize'].setValue('');
      this.productForm.controls['purchasePrize'].setValue('');
      this.productForm.controls['pack'].setValue('');
      this.productForm.controls['retail_Net'].setValue('');
      this.productSubmitted = false;

      this.openProductCanvas(false);
      setTimeout(() => {
        this.productSearchInput?.nativeElement?.focus();
      }, 100);
    }
  }

  onChangeProduct(event: any) {
    if (event) {
      this.productForm.controls['retailPrize'].setValue(event.retailPrize);
      this.productForm.controls['purchasePrize'].setValue(event.purchasePrize);
      this.productForm.controls['pack'].setValue(event.pack);
      this.productForm.controls['retail_Net'].setValue(event.retail_Net);
    }
  }

  getCompanyNameById(companyId: string) {
    var company = this.companyResponse.filter(item => (item.companyId == companyId));
    if (company.length > 0) {
      return company[0].companyName;
    }
    return '';
  }

  getProductNameById(productId: string) {
    var product = this.productResponse.filter(item => (item.productId == productId));
    if (product.length > 0) {
      return product[0].productName;
    }
    return '';
  }

  deleteProduct(index: any) {
    this.productSave.splice(index, 1);
  }

  editProduct(pro: any, i: any) {
    this.productDdlResponse = this.productResponse.filter(item => item.companyId === pro.companyId);
    this.productBtn = 'Update Product';
    this.productForm.controls['index'].setValue(i);
    this.productForm.controls['reportDataId'].setValue(pro.reportDataId);
    this.productForm.controls['companyId'].setValue(pro.companyId);
    this.productForm.controls['productId'].setValue(pro.productId);
    this.productForm.controls['quantity'].setValue(pro.quantity);
    this.productForm.controls['retailPrize'].setValue(pro.retailPrize);
    this.productForm.controls['purchasePrize'].setValue(pro.purchasePrize);
    this.productForm.controls['retail_Net'].setValue(pro.retail_Net);
    this.productForm.controls['discount'].setValue(pro.discount);
    this.productForm.controls['pack'].setValue(pro.pack);
    this.productForm.controls['amount'].setValue(pro.amount);
    this.productForm.controls['profit'].setValue(pro.profit);
    this.productForm.controls['bonus'].setValue(pro.bonus);
  }
}
