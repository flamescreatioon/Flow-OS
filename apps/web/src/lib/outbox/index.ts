export { createDefaultAdapter, createIndexedDbAdapter, createMemoryAdapter } from './adapter';
export type { OutboxAdapter } from './adapter';
export { classifyFailure, createDispatcher } from './dispatcher';
export type {
  DispatcherOptions,
  FailureClass,
  FailureClassification,
  FlushSummary,
  OutboxDispatcher,
  OutboxSender,
} from './dispatcher';
export { createOutboxStore, LAST_SYNCED_AT } from './store';
export type { MarkFailureInput, OutboxStore } from './store';
export { isOutstanding, isSendable } from './types';
export type {
  NewOutboxEntry,
  OutboxEntry,
  OutboxOperationKind,
  OutboxOperationStatus,
} from './types';
