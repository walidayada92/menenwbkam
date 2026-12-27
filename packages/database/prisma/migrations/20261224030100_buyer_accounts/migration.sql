BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE "User" ALTER COLUMN role SET DEFAULT 'BUYER';
UPDATE "User" SET role='BUYER', "updatedAt"=now() WHERE role IN ('SELLER','SHOPPER');
ALTER TABLE "User" ADD CONSTRAINT "User_active_roles"
  CHECK (role IN ('BUYER','ADMIN','DELIVERY'));
COMMIT;
