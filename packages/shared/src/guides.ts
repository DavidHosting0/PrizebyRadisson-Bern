export type GuideListItemDto = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  category: string | null;
  sortOrder: number;
  published: boolean;
  updatedAt: string;
};

export type GuideDetailDto = GuideListItemDto & {
  body: string;
  createdAt: string;
  createdBy: { id: string; name: string; titlePrefix: string };
  updatedBy: { id: string; name: string; titlePrefix: string } | null;
};

export type ReorderGuidesPayload = {
  items: Array<{ id: string; sortOrder: number }>;
};

/** A printed guide (PDF) built from docs/guides, as listed on the guides page. */
export type GuideDocumentDto = {
  /** Stable code such as "GST-02". */
  code: string;
  title: string;
  subtitle: string | null;
  /** Topic key (gaeste, zimmer, …) and its German name and colour. */
  topic: string;
  topicName: string;
  color: string | null;
  /** Position of the topic in the catalogue (Grundlagen first). */
  topicOrder: number;
  /** Who the guide is written for, e.g. "Rezeption, Housekeeping". */
  audience: string | null;
  keywords: string[];
  /** Chapter headings, used for search. */
  sections: string[];
  pages: number;
  updated: string | null;
};
