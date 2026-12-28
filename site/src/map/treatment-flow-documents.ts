import { ALL_CANCERS } from './indicator-layer.ts';
import type { TreatmentFlow } from './treatment-flow.ts';

/** The documents that answer for a cancer type, as `presentTreatmentFlow` takes them. */
export interface FlowDocuments { chosen: TreatmentFlow; all: TreatmentFlow }

export interface FlowDocumentLoader {
  /** Rejects when a document fails; asking again requests it again. */
  load(cancerType: string): Promise<FlowDocuments>;
}

/** The flow documents, requested only when a reading needs them and shared by all its parts. */
export function createFlowDocuments(request: (cancerType: string) => Promise<TreatmentFlow>): FlowDocumentLoader {
  const documents = new Map<string, Promise<TreatmentFlow>>();
  const documentOf = (cancerType: string) => {
    let document = documents.get(cancerType);
    if (!document) {
      document = request(cancerType);
      document.catch(() => documents.delete(cancerType));
      documents.set(cancerType, document);
    }
    return document;
  };
  return {
    async load(cancerType) {
      const [chosen, all] = await Promise.all([documentOf(cancerType), documentOf(ALL_CANCERS)]);
      return { chosen, all };
    },
  };
}
