import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdminUser,
  PayrollMonth,
  SupplierDetail,
  SupplierProduct,
  SuppliersPage,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  BillDto,
  BillPaymentDto,
  EmployeeDto,
  EmployeeOrderDto,
  MonthQueryDto,
  SalaryAdjustmentDto,
  SalaryAdjustmentsDto,
  SalaryChangeDto,
  MoneyOutDto,
  PayrollPaymentDto,
  SupplierDto,
  SupplierPriceNotesDto,
  SupplierPurchaseDto,
} from './dto/payroll.dto.js';
import { PayrollService } from './payroll.service.js';
import { SuppliersService } from './suppliers.service.js';

const Id = () => new ParseUUIDPipe();

@ApiTags('admin: accounts')
@AdminOnly('accounts')
@Controller('admin/accounts')
export class PayrollController {
  constructor(
    private readonly suppliers: SuppliersService,
    private readonly payroll: PayrollService,
  ) {}

  // ------------------------------------------------------------ suppliers

  @Get('suppliers')
  @ApiOperation({ summary: 'Suppliers with what was bought, paid and is due; recent purchases' })
  @ApiOkResponse({ description: 'SuppliersPage' })
  suppliersPage(): Promise<SuppliersPage> {
    return this.suppliers.page();
  }

  @Get('suppliers/products')
  @ApiOperation({ summary: 'Products a supplier can supply, with picture and cost' })
  products(): Promise<SupplierProduct[]> {
    return this.suppliers.products();
  }

  @Get('suppliers/:id')
  @ApiOkResponse({ description: 'SupplierDetail' })
  supplier(@Param('id', Id()) id: string): Promise<SupplierDetail> {
    return this.suppliers.detail(id);
  }

  @Post('suppliers')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  createSupplier(@Body() body: SupplierDto): Promise<void> {
    return this.suppliers.create(body);
  }

  @Put('suppliers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  updateSupplier(@Param('id', Id()) id: string, @Body() body: SupplierDto): Promise<void> {
    return this.suppliers.update(id, body);
  }

  @Put('suppliers/:id/price-notes')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Save the price book notes (and the note) of a supplier' })
  @ApiNoContentResponse()
  setPriceNotes(@Param('id', Id()) id: string, @Body() body: SupplierPriceNotesDto): Promise<void> {
    return this.suppliers.setPriceNotes(id, body.notes, body.note);
  }

  @Delete('suppliers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeSupplier(@Param('id', Id()) id: string): Promise<void> {
    return this.suppliers.remove(id);
  }

  @Post('purchases')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Record a product purchase, paid in full (website stock is not changed)',
  })
  @ApiNoContentResponse()
  purchase(@Body() body: SupplierPurchaseDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    return this.suppliers.purchase(body, admin);
  }

  @Delete('purchases/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removePurchase(@Param('id', Id()) id: string, @CurrentAdmin() admin: AdminUser): Promise<void> {
    return this.suppliers.removePurchase(id, admin);
  }

  @Post('suppliers/:id/payments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Pay a supplier what is due' })
  @ApiNoContentResponse()
  paySupplier(
    @Param('id', Id()) id: string,
    @Body() body: MoneyOutDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    return this.suppliers.pay(id, body, admin);
  }

  @Delete('supplier-payments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeSupplierPayment(@Param('id', Id()) id: string): Promise<void> {
    return this.suppliers.removePayment(id);
  }

  // ------------------------------------------------------------ salary & bills

  @Get('payroll')
  @ApiOperation({ summary: 'The salary sheet and bills of a month' })
  @ApiOkResponse({ description: 'PayrollMonth' })
  payrollMonth(@Query() q: MonthQueryDto): Promise<PayrollMonth> {
    return this.payroll.month(q.month);
  }

  @Post('employees')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  createEmployee(@Body() body: EmployeeDto): Promise<void> {
    return this.payroll.createEmployee(body);
  }

  @Put('employees/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  updateEmployee(@Param('id', Id()) id: string, @Body() body: EmployeeDto): Promise<void> {
    return this.payroll.updateEmployee(id, body);
  }

  @Put('employees-order')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Salary list order' })
  @ApiNoContentResponse()
  reorderEmployees(@Body() body: EmployeeOrderDto): Promise<void> {
    return this.payroll.reorder(body.ids);
  }

  @Post('employees/:id/salary-changes')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'A raise (new monthly salary from a day on)' })
  @ApiNoContentResponse()
  addSalaryChange(
    @Param('id', Id()) id: string,
    @Body() body: SalaryChangeDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    return this.payroll.addSalaryChange(id, body, admin);
  }

  @Delete('salary-changes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeSalaryChange(@Param('id', Id()) id: string): Promise<void> {
    return this.payroll.removeSalaryChange(id);
  }

  @Post('employees/:id/adjustments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Add night shift, a bonus or a cut to a month' })
  @ApiNoContentResponse()
  addAdjustment(
    @Param('id', Id()) id: string,
    @Body() body: SalaryAdjustmentDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    return this.payroll.addAdjustment(id, body, admin);
  }

  @Put('employees/:id/adjustments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Replace a month's night shift, bonus and cut" })
  @ApiNoContentResponse()
  setAdjustments(
    @Param('id', Id()) id: string,
    @Body() body: SalaryAdjustmentsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    return this.payroll.setAdjustments(id, body, admin);
  }

  @Delete('salary-adjustments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeAdjustment(@Param('id', Id()) id: string): Promise<void> {
    return this.payroll.removeAdjustment(id);
  }

  @Delete('employees/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeEmployee(@Param('id', Id()) id: string): Promise<void> {
    return this.payroll.removeEmployee(id);
  }

  @Post('employees/:id/payments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Pay salary or give an advance' })
  @ApiNoContentResponse()
  paySalary(
    @Param('id', Id()) id: string,
    @Body() body: PayrollPaymentDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    return this.payroll.pay(id, body, admin);
  }

  @Delete('salary-payments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeSalaryPayment(@Param('id', Id()) id: string): Promise<void> {
    return this.payroll.removePayment(id);
  }

  @Post('bills')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  createBill(@Body() body: BillDto): Promise<void> {
    return this.payroll.createBill(body);
  }

  @Put('bills/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  updateBill(@Param('id', Id()) id: string, @Body() body: BillDto): Promise<void> {
    return this.payroll.updateBill(id, body);
  }

  @Delete('bills/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeBill(@Param('id', Id()) id: string): Promise<void> {
    return this.payroll.removeBill(id);
  }

  @Post('bills/:id/payments')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  payBill(
    @Param('id', Id()) id: string,
    @Body() body: BillPaymentDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    return this.payroll.payBill(id, body, admin);
  }

  @Delete('bill-payments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeBillPayment(@Param('id', Id()) id: string): Promise<void> {
    return this.payroll.removeBillPayment(id);
  }
}
