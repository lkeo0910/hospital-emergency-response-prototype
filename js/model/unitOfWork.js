/**
 * UnitOfWork provides atomic transactional persistence over the synthetic repository store.
 * Simulated persistence failures trigger rollback, preserving committed records and audit history.
 */
import { PersistenceError } from './entities.js';

export class UnitOfWork {
  constructor(store, simulationConfig, failureLogger) {
    this.store = store;
    this.simulationConfig = simulationConfig;
    this.failureLogger = failureLogger;
  }

  /**
   * Executes workFn against an isolated deep-cloned draft of the store.
   * Commits atomically unless workFn throws or persistence failure is injected.
   */
  runTransaction(actorId, targetLabel, workFn) {
    const draft = structuredClone(this.store);
    const result = workFn(draft);

    if (this.simulationConfig.failNextPersistence) {
      this.simulationConfig.failNextPersistence = false;
      const msg = 'Simulated persistence failure: transaction rolled back. Committed records and audit trail preserved.';
      this.failureLogger.logEvent('PERSISTENCE_FAIL', actorId, targetLabel, msg);
      throw new PersistenceError(msg);
    }

    // Atomic swap of committed collections
    Object.keys(draft).forEach((key) => {
      this.store[key] = draft[key];
    });
    return result;
  }
}
