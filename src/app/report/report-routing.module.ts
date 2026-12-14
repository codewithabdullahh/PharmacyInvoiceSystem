import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SearchReportComponent } from './search-report/search-report.component';
import { AddEditReportComponent } from './add-edit-report/add-edit-report.component';
import { ViewReportComponent } from './view-report/view-report.component';
import { ProfitReportComponent } from './profit-report/profit-report.component';
import { ProfitDetailComponent } from './profit-detail/profit-detail.component';
import { AddEditBillExcelViewComponent } from './add-edit-bill-excel-view/add-edit-bill-excel-view.component';

const routes: Routes = [
  { path: 'searchBill', component: SearchReportComponent },
  { path: 'addEditBill/:reportId/:customerId', component: AddEditReportComponent },
  { path: 'addEditBillExcelView/:reportId/:customerId', component: AddEditBillExcelViewComponent },
  { path: 'viewBill/:reportId/:customerId', component: ViewReportComponent },
  { path: 'profitReport', component: ProfitReportComponent },
  { path: 'profitDetail/:issueDate', component: ProfitDetailComponent }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ReportRoutingModule { }
