/**
 * Controlled Taxonomy for the NEXIS Question Bank.
 *
 * Every semantic tag assigned to a question or part module MUST be a
 * machine-readable identifier registered in `CONTROLLED_TAXONOMY`.
 * Uncontrolled or ad-hoc tags are rejected by validation.
 *
 * To expand the taxonomy without rewriting application logic, register new
 * nodes here (and sync them into Supabase's `taxonomy_nodes` table).
 */

export type TaxonomyDomain =
  | "grammar"
  | "vocabulary"
  | "phonetics"
  | "communication"
  | "reading"
  | "listening"
  | "writing"
  | "speaking";

export interface TaxonomyNode {
  /** Machine-readable dot-delimited identifier, e.g. `grammar.tense.present-simple`. */
  id: string;
  domain: TaxonomyDomain;
  parentId: string | null;
  label: string;
  description: string;
}

export const CONTROLLED_TAXONOMY: readonly TaxonomyNode[] = [
  // Grammar — root & nested topics
  { id: "grammar", domain: "grammar", parentId: null, label: "Grammar", description: "Grammatical accuracy and morphosyntactic structures." },
  { id: "grammar.tense", domain: "grammar", parentId: "grammar", label: "Tenses", description: "Verb tense selection and aspect." },
  { id: "grammar.tense.present-simple", domain: "grammar", parentId: "grammar.tense", label: "Present Simple", description: "Present simple affirmative, negative, and interrogative forms." },
  { id: "grammar.tense.present-continuous", domain: "grammar", parentId: "grammar.tense", label: "Present Continuous", description: "Present progressive actions and near-future plans." },
  { id: "grammar.tense.past-simple", domain: "grammar", parentId: "grammar.tense", label: "Past Simple", description: "Past simple regular/irregular verbs and time expressions." },
  { id: "grammar.tense.past-continuous", domain: "grammar", parentId: "grammar.tense", label: "Past Continuous", description: "Past progressive actions in progress." },
  { id: "grammar.tense.present-perfect", domain: "grammar", parentId: "grammar.tense", label: "Present Perfect", description: "Present perfect experience, duration, and result." },
  { id: "grammar.tense.future-simple", domain: "grammar", parentId: "grammar.tense", label: "Future Simple", description: "Will/won't and future predictions or intentions." },
  { id: "grammar.modal", domain: "grammar", parentId: "grammar", label: "Modal Verbs", description: "Modals of advice, ability, obligation, and permission (should, must, can, might)." },
  { id: "grammar.article", domain: "grammar", parentId: "grammar", label: "Articles", description: "Definite, indefinite, and zero articles (a, an, the)." },
  { id: "grammar.quantifier", domain: "grammar", parentId: "grammar", label: "Quantifiers", description: "Countable/uncountable quantifiers (some, any, much, many, a lot of, how much/many)." },
  { id: "grammar.preposition", domain: "grammar", parentId: "grammar", label: "Prepositions", description: "Prepositions of time, place, direction, and fixed phrases." },
  { id: "grammar.comparison", domain: "grammar", parentId: "grammar", label: "Comparisons", description: "Comparative, superlative, and equality structures." },
  { id: "grammar.comparison.equality", domain: "grammar", parentId: "grammar.comparison", label: "Equality & Difference", description: "as...as, the same as, different from, like." },
  { id: "grammar.comparison.comparative-superlative", domain: "grammar", parentId: "grammar.comparison", label: "Comparative & Superlative", description: "Comparatives (-er/more) and superlatives (-est/most)." },
  { id: "grammar.pronoun", domain: "grammar", parentId: "grammar", label: "Pronouns & Possessives", description: "Personal, possessive, reflexive, and demonstrative pronouns." },
  { id: "grammar.word-form", domain: "grammar", parentId: "grammar", label: "Word Forms", description: "Derivational morphology (noun, verb, adjective, adverb forms)." },
  { id: "grammar.sentence-structure", domain: "grammar", parentId: "grammar", label: "Sentence Structures", description: "Clause patterns, word order, and structural transformations." },
  { id: "grammar.sentence-structure.gerund-infinitive", domain: "grammar", parentId: "grammar.sentence-structure", label: "Gerunds & Infinitives", description: "Verb + V-ing / to-infinitive patterns (like, enjoy, spend, decide)." },
  { id: "grammar.sentence-structure.rearrangement", domain: "grammar", parentId: "grammar.sentence-structure", label: "Sentence Rearrangement", description: "Ordering words or phrases into grammatical sentences." },
  { id: "grammar.sentence-structure.transformation", domain: "grammar", parentId: "grammar.sentence-structure", label: "Sentence Transformation", description: "Rewriting sentences while preserving meaning." },
  { id: "grammar.sentence-structure.imperative", domain: "grammar", parentId: "grammar.sentence-structure", label: "Imperatives & Suggestions", description: "Commands, Let's, Why don't we, How about." },
  { id: "grammar.connector", domain: "grammar", parentId: "grammar", label: "Connectors & Conjunctions", description: "Coordinating and subordinating conjunctions (and, but, so, although, however, because)." },
  { id: "grammar.question-form", domain: "grammar", parentId: "grammar", label: "Question Forms", description: "Wh-questions, Yes/No questions, and tag questions." },

  // Vocabulary
  { id: "vocabulary", domain: "vocabulary", parentId: null, label: "Vocabulary", description: "Lexical knowledge and word usage." },
  { id: "vocabulary.lexical-choice", domain: "vocabulary", parentId: "vocabulary", label: "Lexical Choice", description: "Selecting appropriate words in sentence context." },
  { id: "vocabulary.collocation", domain: "vocabulary", parentId: "vocabulary", label: "Collocations & Phrasal Usage", description: "Common verb-noun and fixed lexical combinations." },
  { id: "vocabulary.spelling", domain: "vocabulary", parentId: "vocabulary", label: "Spelling & Word Recognition", description: "Unscrambling letters or spelling target words accurately." },
  { id: "vocabulary.definition-matching", domain: "vocabulary", parentId: "vocabulary", label: "Definition Matching", description: "Matching words to definitions or picture labels." },

  // Phonetics
  { id: "phonetics", domain: "phonetics", parentId: null, label: "Phonetics", description: "Pronunciation and word stress." },
  { id: "phonetics.pronunciation", domain: "phonetics", parentId: "phonetics", label: "Pronunciation", description: "Distinguishing vowel, consonant, and ending sounds." },
  { id: "phonetics.pronunciation.ed-ending", domain: "phonetics", parentId: "phonetics.pronunciation", label: "-ed Ending Pronunciation", description: "Pronunciation of past -ed endings (/t/, /d/, /ɪd/)." },
  { id: "phonetics.pronunciation.s-es-ending", domain: "phonetics", parentId: "phonetics.pronunciation", label: "-s/-es Ending Pronunciation", description: "Pronunciation of plural/3rd-person -s/-es endings." },
  { id: "phonetics.pronunciation.vowel", domain: "phonetics", parentId: "phonetics.pronunciation", label: "Vowel Sounds", description: "Contrasting monophthongs and diphthongs." },
  { id: "phonetics.pronunciation.consonant", domain: "phonetics", parentId: "phonetics.pronunciation", label: "Consonant Sounds", description: "Contrasting consonant phonemes." },
  { id: "phonetics.word-stress", domain: "phonetics", parentId: "phonetics", label: "Word Stress", description: "Identifying primary syllable stress patterns." },

  // Communication
  { id: "communication", domain: "communication", parentId: null, label: "Communication", description: "Functional language and everyday exchanges." },
  { id: "communication.everyday-exchange", domain: "communication", parentId: "communication", label: "Everyday Exchanges", description: "Short functional responses and polite expressions." },
  { id: "communication.dialogue-completion", domain: "communication", parentId: "communication", label: "Dialogue Completion", description: "Selecting or completing turns in a conversation." },

  // Reading
  { id: "reading", domain: "reading", parentId: null, label: "Reading", description: "Reading comprehension and textual inference." },
  { id: "reading.comprehension", domain: "reading", parentId: "reading", label: "Reading Comprehension", description: "Understanding main ideas, details, and inference in passages." },
  { id: "reading.cloze", domain: "reading", parentId: "reading", label: "Cloze Reading", description: "Completing gapped passages with lexical or grammatical items." },
  { id: "reading.multiple-matching", domain: "reading", parentId: "reading", label: "Multiple Matching", description: "Matching prompts to short texts or people." },
  { id: "reading.true-false", domain: "reading", parentId: "reading", label: "True / False / Yes / No", description: "Verifying statements against a text or picture." },
  { id: "reading.notice-sign", domain: "reading", parentId: "reading", label: "Notices & Short Messages", description: "Interpreting signs, notices, emails, and text messages." },
  { id: "reading.story-completion", domain: "reading", parentId: "reading", label: "Story Completion", description: "Completing sentences or gaps based on a narrative passage." },

  // Listening
  { id: "listening", domain: "listening", parentId: null, label: "Listening", description: "Auditory comprehension across short and extended recordings." },
  { id: "listening.picture-matching", domain: "listening", parentId: "listening", label: "Listen & Match Picture", description: "Connecting names or items to people/objects in a scene." },
  { id: "listening.note-completion", domain: "listening", parentId: "listening", label: "Listen & Write / Note Completion", description: "Extracting names, numbers, and factual details into notes." },
  { id: "listening.multiple-matching", domain: "listening", parentId: "listening", label: "Listening Multiple Matching", description: "Matching speakers or items to lettered options." },
  { id: "listening.multiple-choice", domain: "listening", parentId: "listening", label: "Listening Multiple Choice", description: "Selecting the correct picture or text option while listening." },
  { id: "listening.color-and-write", domain: "listening", parentId: "listening", label: "Listen, Colour & Write", description: "Interactive picture colouring and labelling tasks." },

  // Writing
  { id: "writing", domain: "writing", parentId: null, label: "Writing", description: "Productive written responses." },
  { id: "writing.guided-response", domain: "writing", parentId: "writing", label: "Guided Written Response", description: "Completing short guided sentences or picture descriptions." },
  { id: "writing.short-message", domain: "writing", parentId: "writing", label: "Short Email / Message", description: "Writing a concise email or note addressing prompts." },
  { id: "writing.picture-story", domain: "writing", parentId: "writing", label: "Picture Story Writing", description: "Writing a short story based on picture prompts." },

  // Speaking
  { id: "speaking", domain: "speaking", parentId: null, label: "Speaking", description: "Spoken interaction and production (extensible)." },
  { id: "speaking.interview", domain: "speaking", parentId: "speaking", label: "Personal Questions", description: "Responding to personal and familiar topic questions." },
  { id: "speaking.picture-description", domain: "speaking", parentId: "speaking", label: "Picture Description", description: "Describing scenes and comparing pictures." },
] as const;

const TAXONOMY_BY_ID = new Map<string, TaxonomyNode>(
  CONTROLLED_TAXONOMY.map((node) => [node.id, node]),
);

export function isValidTaxonomyId(id: string): boolean {
  return TAXONOMY_BY_ID.has(id);
}

export function getTaxonomyNode(id: string): TaxonomyNode | undefined {
  return TAXONOMY_BY_ID.get(id);
}

/** Filters and deduplicates tags, rejecting any uncontrolled tag IDs. */
export function validateControlledTags(tags: readonly string[]): {
  valid: string[];
  invalid: string[];
} {
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const tag of tags) {
    if (seen.has(tag)) continue;
    seen.add(tag);
    if (isValidTaxonomyId(tag)) valid.push(tag);
    else invalid.push(tag);
  }

  return { valid, invalid };
}

/** Returns a tag and all of its ancestor taxonomy IDs (for hierarchical queries). */
export function expandTaxonomyAncestors(id: string): string[] {
  const chain: string[] = [];
  let cursor: TaxonomyNode | undefined = TAXONOMY_BY_ID.get(id);
  while (cursor) {
    chain.push(cursor.id);
    cursor = cursor.parentId ? TAXONOMY_BY_ID.get(cursor.parentId) : undefined;
  }
  return chain;
}
