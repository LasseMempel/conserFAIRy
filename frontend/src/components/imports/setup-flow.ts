/** Steps of the three-file setup, in order. */
export const SETUP_STEPS = ["vocabulary", "ontology", "profile", "done"] as const
export type SetupStep = (typeof SETUP_STEPS)[number]
