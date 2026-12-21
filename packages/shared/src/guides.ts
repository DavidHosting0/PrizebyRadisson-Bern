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

/** Languages the printed guides exist in. German is complete; English covers some guides. */
export const GUIDE_LANGUAGES = ['de', 'en'] as const;
export type GuideLanguage = (typeof GUIDE_LANGUAGES)[number];

/**
 * Which printed guides a person reads: English for the English app language, German for
 * every other language. A guide without an English version is shown in German.
 */
export function guideLanguageFor(locale: string | null | undefined): GuideLanguage {
  return locale === 'en' ? 'en' : 'de';
}

/** A printed guide (PDF) built from docs/guides, as listed on the guides page. */
export type GuideDocumentDto = {
  /** Stable code such as "GST-02". The same in every language. */
  code: string;
  /** Language of this version: the one asked for, or German when there is no translation. */
  lang: GuideLanguage;
  title: string;
  subtitle: string | null;
  /** Topic key (gaeste, zimmer, …) and its name (in `lang`) and colour. */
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

/** Who sees one printed guide. Admin accounts always see every guide. */
export type GuideDocumentAccessRuleDto = {
  code: string;
  /** Everyone who may read guides sees it, also roles created later. */
  everyone: boolean;
  /** Roles that see the guide when `everyone` is false. */
  roleIds: string[];
};

export type GuideDocumentAccessGuideDto = GuideDocumentAccessRuleDto & {
  title: string;
  topic: string;
  topicName: string;
  color: string | null;
  topicOrder: number;
  audience: string | null;
  /** Written for admins: hidden from other users by default. */
  adminGuide: boolean;
  /** No admin change yet: the guide follows the default. */
  isDefault: boolean;
};

export type GuideDocumentAccessDto = {
  roles: { id: string; name: string; color: string; memberCount: number }[];
  guides: GuideDocumentAccessGuideDto[];
};

export type SetGuideDocumentAccessPayload = { items: GuideDocumentAccessRuleDto[] };
