import type { Settings } from "./settings";

/** The choices a link can make for a visit. */
export const LOAN_KEYS = [
  "techniqueId",
  "character",
  "side",
  "mode",
  "isTimed",
  "speed",
  "method",
  "deviceId",
  "keyDeviceId",
  "shownDeviceId",
] as const;
export type LoanKey = (typeof LOAN_KEYS)[number];
type LoanValue = string | number | boolean | undefined;

export interface Loan {
  key: LoanKey;
  /** What the player had chosen before, and what is saved. */
  own: LoanValue;
  lent: LoanValue;
  /** The technique a method belongs to. */
  techniqueId: string;
}

const LAB_KEYS = ["deviceId", "keyDeviceId", "shownDeviceId"] as const;
type LabKey = (typeof LAB_KEYS)[number];
const isLabKey = (key: LoanKey): key is LabKey =>
  LAB_KEYS.some((item) => item === key);

const read = (
  state: Settings,
  key: LoanKey,
  techniqueId: string,
): LoanValue => {
  if (key === "method") return state.routes[techniqueId];
  if (isLabKey(key)) return state.lab[key];
  return state[key];
};

const write = (state: Settings, { key, own, techniqueId }: Loan): Settings => {
  if (isLabKey(key)) return { ...state, lab: { ...state.lab, [key]: own } };
  if (key !== "method") return { ...state, [key]: own };
  const { [techniqueId]: _lent, ...routes } = state.routes;
  return {
    ...state,
    routes:
      typeof own === "string" ? { ...routes, [techniqueId]: own } : routes,
  };
};

export const stillLent = (state: Settings, loans: readonly Loan[]): Loan[] =>
  loans.filter((loan) => read(state, loan.key, loan.techniqueId) === loan.lent);

/** Runs a change and notes what it replaced. An older loan keeps the player's first own value. */
export const lend = (
  state: Settings,
  loans: readonly Loan[],
  change: () => void,
): Loan[] => {
  const before = LOAN_KEYS.map(
    (key) => [key, read(state, key, state.techniqueId)] as const,
  );
  const routes = { ...state.routes };
  change();
  const { techniqueId } = state;
  const kept = stillLent(state, loans);
  const fresh = before.flatMap(([key, value]): Loan[] => {
    const own = key === "method" ? routes[techniqueId] : value;
    const lent = read(state, key, techniqueId);
    if (
      own === lent ||
      kept.some((loan) => loan.key === key && loan.techniqueId === techniqueId)
    )
      return [];
    const earlier = loans.find(
      (loan) =>
        loan.key === key &&
        (key !== "method" || loan.techniqueId === techniqueId),
    );
    return [{ key, own: earlier ? earlier.own : own, lent, techniqueId }];
  });
  return [
    ...kept.filter(
      (loan) =>
        !fresh.some(
          (item) =>
            item.key === loan.key && item.techniqueId === loan.techniqueId,
        ),
    ),
    ...fresh,
  ];
};

/** The settings as the player left them, without anything a link lent. */
export const giveBack = (state: Settings, loans: readonly Loan[]): Settings =>
  loans.reduce(write, state);
