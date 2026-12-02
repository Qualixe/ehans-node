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
  StockChoice,
  SupplierDetail,
  SuppliersPage,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  BillDto,
  BillPaymentDto,
  EmployeeDto,
  MonthQueryDto,
  MoneyOutDto,
  PayrollPaymentDto,
  SupplierDto,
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
  @ApiOperation({ summary: 'Products and variants that can be bought in' })
  stockChoices(): Promise<StockChoice[]> {
    return this.suppliers.stockChoices();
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

  @Delete('suppliers/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeSupplier(@Param('id', Id()) id: string): Promise<void> {
    return this.suppliers.remove(id);
  }

  @Post('purchases')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Record a stock purchase (adds stock, pays now, the rest is due)' })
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
