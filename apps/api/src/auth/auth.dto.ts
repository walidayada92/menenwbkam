import { Transform } from 'class-transformer';
import { mobile, egyptMobile } from './mobile';
import {
  IsByteLength,
  IsEmail,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
export class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Matches(/^\+?[0-9]{8,15}$/) phone!: string;
  @IsString() @MinLength(10) @IsByteLength(10, 72) password!: string;
  @IsIn(['BUYER']) role: 'BUYER' = 'BUYER';
}
export class LoginDto {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(1) @IsByteLength(1, 72) password!: string;
}
export class UserProfileDto {
  @Transform(({ value }) => value?.trim())
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @Transform(({ value }) => value?.trim())
  @IsString()
  @Matches(/^\+?[0-9]{8,15}$/)
  phone!: string;
}

export class DeliveryAccount {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(10) @IsByteLength(10, 72) password!: string;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
}

export class DriverReset {
  @IsString() @MinLength(10) @IsByteLength(10, 72) password!: string;
}

export class PhoneCode {
  @Transform(({ value })=>mobile(value)) @Matches(egyptMobile) phone!: string;
}
export class PhoneRegistration extends PhoneCode {
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsString() @MinLength(10) @IsByteLength(10,72) password!: string;
  @Transform(({value})=> typeof value==='string'?value.replace(/[٠-٩]/g,(c:string)=>String(c.charCodeAt(0)-1632)).trim():value)
  @Matches(/^\d{6}$/) code!: string;
}
export class PhoneLogin extends PhoneCode {
  @IsString() @MinLength(1) @IsByteLength(1,72) password!: string;
}
