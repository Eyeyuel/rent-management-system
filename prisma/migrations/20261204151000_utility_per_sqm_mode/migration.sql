-- Convert legacy VARIABLE and METERED utility templates and lease configs to PER_SQM
UPDATE "UtilityTemplate"
SET
  "billingMode" = 'PER_SQM',
  "unitLabel" = 'm²',
  "defaultAmountCents" = 0
WHERE "billingMode" IN ('VARIABLE', 'METERED');

UPDATE "LeaseUtilityConfig"
SET
  "billingMode" = 'PER_SQM',
  "unitLabel" = 'm²',
  "fixedAmountCents" = 0
WHERE "billingMode" IN ('VARIABLE', 'METERED');
