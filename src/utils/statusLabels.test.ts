import { describe, it, expect } from 'vitest';
import { ALL_STATUSES, STATUS_LABELS } from './statusLabels';

describe('statusLabels (G15, TC-28)', () => {
  it('setiap status punya teks, alasan, dan tindakan tidak kosong', () => {
    for (const s of ALL_STATUSES) {
      const l = STATUS_LABELS[s];
      expect(l, s).toBeDefined();
      expect(l.text.length, `${s}.text`).toBeGreaterThan(0);
      expect(l.reason.length, `${s}.reason`).toBeGreaterThan(0);
      expect(l.action.length, `${s}.action`).toBeGreaterThan(0);
    }
  });
  it('mencakup status kunci rencana', () => {
    for (const s of ['needs_rate', 'perlu_verifikasi', 'pending', 'legacy', 'dibatalkan_tutor', 'dibatalkan_administratif']) {
      expect(ALL_STATUSES).toContain(s);
    }
  });
});
