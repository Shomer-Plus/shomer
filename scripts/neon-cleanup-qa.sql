-- Audited One-Time Neon Production DB Hygiene Script (ADR-0030)
-- Safely removes synthetic CI/QA/Walkthrough test accounts ONLY.
-- Strictly preserves real human accounts (e.g. eliyahutrab@gmail.com) and demo@shomer.app.
-- Run manually in the Neon SQL Editor after inspecting the SELECT preview.

BEGIN;

-- Step 1: Preview accounts scheduled for removal
SELECT id, email, name, account_type, created_at
FROM users
WHERE email NOT IN ('eliyahutrab@gmail.com', 'demo@shomer.app')
  AND (
    email LIKE '%@shomer-test.local'
    OR email LIKE '%@shomer.test'
    OR email LIKE 'qa_%@shomer.app'
    OR email LIKE 'pixel-%@shomer.app'
    OR email LIKE 'he-android-%@shomer.app'
    OR email LIKE 'android-proof-%@shomer.app'
    OR email LIKE 'cohen-%@shomer.app'
  )
ORDER BY created_at DESC;

-- Step 2: Delete synthetic test users (cascades to owned devices/requests if FK cascade is active)
DELETE FROM users
WHERE email NOT IN ('eliyahutrab@gmail.com', 'demo@shomer.app')
  AND (
    email LIKE '%@shomer-test.local'
    OR email LIKE '%@shomer.test'
    OR email LIKE 'qa_%@shomer.app'
    OR email LIKE 'pixel-%@shomer.app'
    OR email LIKE 'he-android-%@shomer.app'
    OR email LIKE 'android-proof-%@shomer.app'
    OR email LIKE 'cohen-%@shomer.app'
  );

COMMIT;
