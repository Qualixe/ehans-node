import { ApiProperty } from '@nestjs/swagger';
import { FAQ_CATEGORY_KEYS, type FaqCategory, type FaqInput } from '@ehans/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class FaqDto implements FaqInput {
  @ApiProperty({ enum: FAQ_CATEGORY_KEYS })
  @IsIn(FAQ_CATEGORY_KEYS, { message: 'Choose a category.' })
  category: FaqCategory;

  @ApiProperty({ maxLength: 300 })
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Enter the question.' })
  @MaxLength(300)
  question: string;

  @ApiProperty({ maxLength: 3000, description: 'Plain text; blank line = new paragraph' })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Enter the answer.' })
  @MaxLength(3000)
  answer: string;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class FaqMoveDto {
  @ApiProperty({ enum: ['up', 'down'] })
  @IsIn(['up', 'down'])
  direction: 'up' | 'down';
}

export class FaqIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}
