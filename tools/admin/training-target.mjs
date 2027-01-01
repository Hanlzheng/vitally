import { assertClassroomTarget } from "./classroom-target.mjs";
import { requireTarget } from "./target-common.mjs";

// Practice cases go to this one project and season, whatever the settings say.
export const TRAINING_PROJECT_REF = "wsidbnuvkrvknesrqswp";
export const TRAINING_SEASON = 2027;

export async function assertTrainingTarget({
  env = process.env,
  manifest,
  assertClassroom = assertClassroomTarget,
} = {}) {
  requireTarget(env.VITALLY_CLASSROOM_PROJECT_REF === TRAINING_PROJECT_REF);
  return assertClassroom({ env, manifest });
}
