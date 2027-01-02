import { ALL_CANCERS } from './indicator-layer.ts';
import type { FlowDocuments, TreatmentFlow } from './treatment-flow.ts';

export interface FlowDocumentLoader {
  /** Rejects when a document fails; asking again requests it again. */
  load(cancerType: string): Promise<FlowDocuments>;
}

/** A document requested only when asked for and then kept; a failure is not, so that asking again requests it again. */
export function rememberDocument<T>(request: () => Promise<T>): () => Promise<T> {
  let document: Promise<T> | undefined;
  return () => {
    if (!document) {
      document = request();
      document.catch(() => { document = undefined; });
    }
    return document;
  };
}

/** The flow documents, requested only when a reading needs them and shared by all its parts. */
export function createFlowDocuments(request: (cancerType: string) => Promise<TreatmentFlow>): FlowDocumentLoader {
  const documents = new Map<string, () => Promise<TreatmentFlow>>();
  const documentOf = (cancerType: string) => {
    if (!documents.has(cancerType)) documents.set(cancerType, rememberDocument(() => request(cancerType)));
    return documents.get(cancerType)!();
  };
  return {
    async load(cancerType) {
      const [chosen, all] = await Promise.all([documentOf(cancerType), documentOf(ALL_CANCERS)]);
      return { chosen, all };
    },
  };
}
