/**
 * Adapter Pattern: IPowerBIClient implementation isolating Power BI API details.
 * Clearly identified as a simulated adapter for Milestone 2 prototype verification
 * (not a live Power BI Embedded / REST workspace connection).
 */
import { ExternalServiceError } from '../model/entities.js';

export class PowerBIAdapter {
  constructor(simConfig) {
    this.simConfig = simConfig;
    this.providerLabel = 'Simulated Power BI Adapter (Mocked API Contract)';
  }

  /**
   * Simulates requesting authorised visualisations from Power BI for the given metrics & operational snapshot.
   */
  requestVisualisations({ metrics, departments, period, snapshot }) {
    if (this.simConfig.failPowerBI) {
      throw new ExternalServiceError('Power BI Service', 'Power BI reporting service is temporarily unavailable (simulated outage).');
    }

    const delaySeconds = this.simConfig.delayDashboardData ? 95 : 15; // NFR-03 threshold is 60s
    const isStale = delaySeconds > 60;
    const nowMs = Date.now();
    const categoryUpdatedAt = (offsetSec) => new Date(nowMs - offsetSec * 1000).toISOString();

    const beds = snapshot.beds.filter((b) => departments.some((d) => b.wardId.replace('W-', 'D-') === d) || departments.includes('D-ALL'));
    const stays = snapshot.stays.filter((s) => departments.some((d) => s.wardId.replace('W-', 'D-') === d) || departments.includes('D-ALL'));
    const staffing = snapshot.staffing.filter((st) => departments.includes(st.departmentId) || departments.includes('D-ALL'));
    const equipment = snapshot.equipment;

    const noMatchingData =
      this.simConfig.emptyDashboardData ||
      (beds.length === 0 && stays.length === 0 && staffing.length === 0 && equipment.length === 0);

    if (noMatchingData) {
      return {
        providerLabel: this.providerLabel,
        empty: true,
        isStale: false,
        freshnessThresholdSeconds: 60,
        categories: {},
        visuals: [],
      };
    }

    const visuals = [];
    if (metrics.includes('readyBeds')) {
      const ready = beds.filter((b) => b.status === 'Ready').length;
      visuals.push({ id: 'readyBeds', title: 'Ready Beds', value: ready, total: beds.length, unit: 'beds', category: 'Beds', updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale });
    }
    if (metrics.includes('occupiedBeds')) {
      const occ = beds.filter((b) => b.status === 'Occupied').length;
      visuals.push({ id: 'occupiedBeds', title: 'Occupied Beds', value: occ, total: beds.length, unit: 'beds', category: 'Beds', updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale });
    }
    if (metrics.includes('staffingTotal')) {
      const totalStaff = staffing.reduce((acc, s) => acc + s.availableCount, 0);
      visuals.push({
        id: 'staffingTotal',
        title: 'Recorded Available Staff',
        value: totalStaff,
        total: staffing.length,
        unit: 'staff across recorded slots',
        displayFormat: 'count-across-slots',
        category: 'Staffing',
        updatedAtUtc: categoryUpdatedAt(delaySeconds),
        isStale,
      });
    }
    if (metrics.includes('operationalEquip')) {
      const opAvail = equipment.filter((e) => e.condition === 'Operational' && e.availability === 'Available').length;
      visuals.push({ id: 'operationalEquip', title: 'Operational & Available Equipment', value: opAvail, total: equipment.length, unit: 'units', category: 'Equipment', updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale });
    }
    if (metrics.includes('dischargeDelayMinutes')) {
      const activeDischarges = stays.filter((s) => s.dischargeStatus === 'Planned' || s.dischargeStatus === 'In progress').length;
      visuals.push({ id: 'dischargeDelayMinutes', title: 'Active / Pending Discharges', value: activeDischarges, total: stays.length, unit: 'stays', category: 'Discharges', updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale });
    }

    return {
      providerLabel: this.providerLabel,
      empty: false,
      isStale,
      freshnessThresholdSeconds: 60,
      period,
      categories: {
        Beds: { updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale },
        Discharges: { updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale },
        Staffing: { updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale },
        Equipment: { updatedAtUtc: categoryUpdatedAt(delaySeconds), isStale },
      },
      visuals,
    };
  }
}
