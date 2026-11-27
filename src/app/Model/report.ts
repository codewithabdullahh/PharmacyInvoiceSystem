export interface ReportSearch {
  rowNum: number;
  totalItems: number;
  customerName: string;
  customerCode: string;
  issueDate: Date;
  customerId: string;
  reportId: string;
  totalPrice: number;
  profit: number;
}
export interface ReportData {
  customerCode: string;
  customerName: string;
  customerAddress: string;
  reportId: string;
  customerId: string;
  quantity: number;
  productName: string;
  companyName: string;
  pack: string;
  retailPrize: number;
  retail_Net: number; 
  discount: number;
  bonus: number;
  amount: number;
  createdOn: Date;
  totalPrice: number;
}
export interface ProfitReportItem {
  issueDate: string;
  totalBills: number;
  totalQuantity: number;
  totalBonus: number;
  netSales: number;
  totalCost: number;
  netProfit: number;
}
export interface ProfitMarginGridResponse {
  srNo: number;
  totalItems: number;
  issueDate: string;
  totalBill: number;
  totalPrice: number;
  profit: number;
}
export interface DailyProfitDetailItem {
  reportId: number;
  profit: number;
  totalPrice: number;
  createdOn: string;
  customerName: string;
  customerCode: string;
}
