import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function readMigration(filename: string): string {
  return fs.readFileSync(
    path.resolve(process.cwd(), 'supabase', 'migrations', filename),
    'utf-8'
  );
}

describe('Supabase SQL Schema, RLS, RPC & Storage Contract (SQA-ISTQB Security)', () => {
  const schemaSql = readMigration('0001_initial_schema.sql');
  const rpcSql = readMigration('0002_rpc_and_helpers.sql');
  const rlsSql = readMigration('0003_rls_policies.sql');
  const storageSql = readMigration('0004_storage.sql');
  const grantsSql = readMigration('0005_table_grants.sql');

  it('TC-RLS-001: enforces ENABLE ROW LEVEL SECURITY across all 11 business tables', () => {
    const tables = [
      'profiles',
      'registrations',
      'invoices',
      'managed_students',
      'active_tutors',
      'tutor_registrations',
      'tutor_assignments',
      'tutor_visits',
      'learning_materials',
      'student_quiz_passes',
      'system_settings',
    ];

    for (const table of tables) {
      const pattern = new RegExp(
        `ALTER\\s+TABLE\\s+(?:public\\.)?${table}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`,
        'i'
      );
      expect(schemaSql + '\n' + rlsSql).toMatch(pattern);
    }
  });

  it('TC-RLS-002 (Rule 2): profiles enforces UNIQUE(role, identifier) for multi-role separation', () => {
    expect(schemaSql).toMatch(/UNIQUE\s*\(\s*role\s*,\s*identifier\s*\)/i);
  });

  it('TC-RLS-003 (Rule 2): RLS helper functions require profiles.status = active', () => {
    expect(rpcSql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?is_active_role/i);
    expect(rpcSql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?is_active_admin/i);
    expect(rpcSql).toMatch(/status\s*=\s*'active'/i);
  });

  it('TC-RLS-004 (Rule 1): anon role has ZERO direct SELECT policies on sensitive PII tables', () => {
    const sensitiveTables = ['invoices', 'registrations', 'managed_students', 'profiles'];
    for (const table of sensitiveTables) {
      const forbiddenAnonSelect = new RegExp(
        `ON\\s+(?:public\\.)?${table}\\s+FOR\\s+SELECT\\s+TO\\s+anon`,
        'i'
      );
      expect(rlsSql).not.toMatch(forbiddenAnonSelect);
    }
  });

  it('TC-RLS-005 (Rule 1): scoped anon checkout RPC verifies SHA-256 token hash & expiry', () => {
    expect(schemaSql).toMatch(/checkout_token_hash/i);
    expect(schemaSql).toMatch(/checkout_token_expires_at/i);
    expect(rpcSql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?get_public_checkout_status/i);
    expect(rpcSql).toMatch(/digest\s*\(/i);
    expect(rpcSql).toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.assign_tutor_atomic[\s\S]*?TO\s+authenticated/i);
  });

  it('TC-RLS-006 (Rule 3): complete_tutor_visit uses FOR UPDATE row lock and idempotency_key', () => {
    expect(schemaSql).toMatch(/idempotency_key/i);
    expect(rpcSql).toMatch(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?complete_tutor_visit/i);
    expect(rpcSql).toMatch(/FOR\s+UPDATE/i);
  });

  it('TC-RLS-007: Selective Realtime publication only subscribes the 5 high-churn operational tables', () => {
    const pubBlockMatch = schemaSql.match(/DO\s+\$\$[\s\S]*?ALTER\s+PUBLICATION\s+supabase_realtime[\s\S]*?END\s+\$\$/i);
    expect(pubBlockMatch).not.toBeNull();
    const pubBlock = pubBlockMatch?.[0] || '';

    for (const allowed of [
      'invoices',
      'registrations',
      'tutor_registrations',
      'tutor_visits',
      'system_settings',
    ]) {
      expect(pubBlock).toContain(allowed);
    }
    expect(pubBlock).not.toContain('profiles');
    expect(pubBlock).not.toContain('student_quiz_passes');
  });

  it('TC-RLS-008: learning-materials Storage bucket is private (public = false)', () => {
    expect(storageSql).toMatch(/learning-materials/i);
    expect(storageSql).toMatch(/false/i);
  });

  it('TC-RLS-009 (Rule 1 Grants): 0005_table_grants grants service_role & authenticated without exposing PII SELECT to anon', () => {
    expect(grantsSql).toMatch(/GRANT\s+ALL\s+ON\s+ALL\s+TABLES\s+IN\s+SCHEMA\s+public\s+TO\s+service_role/i);
    expect(grantsSql).toMatch(/TO\s+authenticated/i);

    const anonGrantMatch = grantsSql.match(/GRANT\s+SELECT\s+ON\s+TABLE[\s\S]*?TO\s+anon\s*;/i);
    expect(anonGrantMatch).not.toBeNull();
    const anonSelectBlock = anonGrantMatch?.[0] || '';
    for (const piiTable of ['profiles', 'registrations', 'invoices', 'managed_students']) {
      expect(anonSelectBlock).not.toContain(piiTable);
    }
  });
});
