import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddEditBillExcelViewComponent } from './add-edit-bill-excel-view.component';

describe('AddEditBillExcelViewComponent', () => {
  let component: AddEditBillExcelViewComponent;
  let fixture: ComponentFixture<AddEditBillExcelViewComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AddEditBillExcelViewComponent]
    })
    .compileComponents();
    
    fixture = TestBed.createComponent(AddEditBillExcelViewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
