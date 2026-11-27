/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MAINTENANCE_STORAGE_KEY = 'bf_maintenance_mode';
export const MAINTENANCE_TARGET_KEY = 'bf_maintenance_target_time';

export interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
}

let inMemoryMaintenanceActive = false;
let inMemoryMaintenanceTarget = 0;

export function syncMaintenanceMemoryState(isActive: boolean, targetTimestamp: number): void {
  inMemoryMaintenanceActive = Boolean(isActive);
  inMemoryMaintenanceTarget = isActive ? Number(targetTimestamp || 0) : 0;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('bf_maintenance_status_changed'));
  }
}

export function isMaintenanceActive(): boolean {
  return inMemoryMaintenanceActive;
}

export function getMaintenanceTargetTimestamp(): number {
  return inMemoryMaintenanceTarget;
}

export function enableMaintenanceMode(days: number = 7): void {
  const targetTime = Date.now() + days * 24 * 60 * 60 * 1000;
  syncMaintenanceMemoryState(true, targetTime);
}

export function disableMaintenanceMode(): void {
  syncMaintenanceMemoryState(false, 0);
}

export function calculateTimeRemaining(
  targetTimestamp: number,
  currentTimestamp: number = Date.now()
): TimeRemaining {
  const diff = targetTimestamp - currentTimestamp;

  if (diff <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isExpired: true,
    };
  }

  const second = 1000;
  const minute = second * 60;
  const hour = minute * 60;
  const day = hour * 24;

  const days = Math.floor(diff / day);
  const hours = Math.floor((diff % day) / hour);
  const minutes = Math.floor((diff % hour) / minute);
  const seconds = Math.floor((diff % minute) / second);

  return {
    days,
    hours,
    minutes,
    seconds,
    isExpired: false,
  };
}
