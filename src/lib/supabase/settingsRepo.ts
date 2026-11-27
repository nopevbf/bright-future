import type { SupabaseClient } from '@supabase/supabase-js';
import type { MaintenanceConfig } from '../../types/database';
import type { MidtransSettingsConfig } from '../../utils/midtransSettings';
import { DEFAULT_MIDTRANS_SETTINGS } from '../../utils/midtransSettings';
import { getSupabaseClient, isSupabaseConfigured } from './client';

export async function fetchMaintenanceStatus(
  client?: SupabaseClient
): Promise<MaintenanceConfig | null> {
  if (!client && !isSupabaseConfigured()) return null;
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('system_settings')
    .select('value, updated_at, updated_by')
    .eq('key', 'maintenance')
    .maybeSingle();

  if (error || !data?.value) return null;
  return data.value as MaintenanceConfig;
}

export async function saveMaintenanceStatus(
  isActive: boolean,
  days: number = 7,
  reason: string = 'Pemeliharaan sistem berkala',
  client?: SupabaseClient
): Promise<MaintenanceConfig> {
  const supabase = client || getSupabaseClient();
  const targetTimestamp = isActive ? Date.now() + days * 24 * 60 * 60 * 1000 : 0;
  const payload: MaintenanceConfig = {
    isActive,
    targetTimestamp,
    days,
    reason,
    updatedAt: new Date().toISOString(),
    updatedBy: 'admin',
  };

  const { error } = await supabase.from('system_settings').upsert(
    {
      key: 'maintenance',
      value: payload,
      updated_at: payload.updatedAt,
      updated_by: 'admin',
    },
    { onConflict: 'key' }
  );

  if (error) {
    throw new Error(error.message);
  }

  return payload;
}

export function subscribeMaintenanceStatus(
  onUpdate: (data: MaintenanceConfig) => void,
  onError?: (err: unknown) => void,
  client?: SupabaseClient
): () => void {
  if (!client && !isSupabaseConfigured()) return () => {};
  const supabase = client || getSupabaseClient();

  void fetchMaintenanceStatus(supabase)
    .then((data) => {
      if (data) onUpdate(data);
    })
    .catch((err) => {
      if (onError) onError(err);
    });

  const channel = supabase
    .channel(`system_settings_maintenance_${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'system_settings', filter: 'key=eq.maintenance' },
      (payload) => {
        const val = (payload.new as any)?.value as MaintenanceConfig | undefined;
        if (val) onUpdate(val);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function fetchMidtransSettingsFromDb(
  client?: SupabaseClient
): Promise<MidtransSettingsConfig | null> {
  if (!client && !isSupabaseConfigured()) return null;
  const supabase = client || getSupabaseClient();
  const { data, error } = await supabase
    .from('system_settings')
    .select('value')
    .eq('key', 'midtrans')
    .maybeSingle();

  if (error || !data?.value) return null;
  const val = data.value as Partial<MidtransSettingsConfig>;
  return {
    feeType: val.feeType === 'percentage' ? 'percentage' : 'flat',
    feeAmount: typeof val.feeAmount === 'number' ? Math.max(0, val.feeAmount) : DEFAULT_MIDTRANS_SETTINGS.feeAmount,
    isCustomerFee: val.isCustomerFee !== false,
    enabledMethods:
      Array.isArray(val.enabledMethods) && val.enabledMethods.length > 0
        ? val.enabledMethods
        : [...DEFAULT_MIDTRANS_SETTINGS.enabledMethods],
    customMethodFees: val.customMethodFees || {},
    updatedAt: val.updatedAt,
    updatedBy: val.updatedBy,
  };
}

export async function saveMidtransSettingsToDb(
  settings: MidtransSettingsConfig,
  client?: SupabaseClient
): Promise<void> {
  const supabase = client || getSupabaseClient();
  const payload: MidtransSettingsConfig = {
    feeType: settings.feeType,
    feeAmount: settings.feeAmount,
    isCustomerFee: settings.isCustomerFee,
    enabledMethods: settings.enabledMethods,
    customMethodFees: settings.customMethodFees || {},
    updatedAt: settings.updatedAt || new Date().toISOString(),
    updatedBy: settings.updatedBy || 'admin',
  };

  const { error } = await supabase.from('system_settings').upsert(
    {
      key: 'midtrans',
      value: payload,
      updated_at: payload.updatedAt,
      updated_by: payload.updatedBy,
    },
    { onConflict: 'key' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export function subscribeMidtransSettings(
  onUpdate: (data: MidtransSettingsConfig) => void,
  onError?: (err: unknown) => void,
  client?: SupabaseClient
): () => void {
  if (!client && !isSupabaseConfigured()) return () => {};
  const supabase = client || getSupabaseClient();

  void fetchMidtransSettingsFromDb(supabase)
    .then((data) => {
      if (data) onUpdate(data);
    })
    .catch((err) => {
      if (onError) onError(err);
    });

  const channel = supabase
    .channel(`system_settings_midtrans_${Date.now()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'system_settings', filter: 'key=eq.midtrans' },
      (payload) => {
        const val = (payload.new as any)?.value as MidtransSettingsConfig | undefined;
        if (val) onUpdate(val);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
