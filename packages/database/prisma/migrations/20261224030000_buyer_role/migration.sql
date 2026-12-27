-- The enum is also used by historical audit records.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'BUYER';
