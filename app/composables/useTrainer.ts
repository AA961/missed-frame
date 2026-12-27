import { computed, reactive, ref, shallowRef, watch } from "vue";
import type { AttemptRecord, RepResult, SpeedClass } from "@/types/result";
import type { Route, Technique } from "@/types/technique";
import type { RelEvent, Side } from "@/types/input";
import {
  noteOf,
  SoundEngine,
  type SoundName,
} from "@/engine/audio/soundEngine";
import {
  drillFor,
  filterAttempts,
  summarise,
} from "@/engine/analytics/analytics";
import {
  explain,
  praise,
  type Advice,
  type CoachContext,
} from "@/engine/coaching/explain";
import type { Recording } from "@/engine/replay/recording";
import { buildReplay, ReplayPlayer } from "@/engine/replay/replay";
import { ChallengeRun, EnduranceRun, PlanRun } from "@/engine/session/goals";
import {
  PracticeSession,
  type SessionConfig,
} from "@/engine/session/practiceSession";
import { CHALLENGES, type Challenge } from "@/techniques/challenges";
import {
  baseRouteId,
  methodsFor,
  techniqueById,
  techniquesFor,
} from "@/techniques/library";
import { canHoldOpposites, routeForDevice } from "@/engine/execution/execution";
import { MODE_INFO, type ModeId, type ModeStatus } from "@/techniques/modes";
import type { Plan, PlanBlock } from "@/techniques/plans";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import { moverOf } from "@/controllers/setup";
import { useControllers } from "./useControllers";
import { enterFullscreen, toggleFullscreen } from "./useFullscreen";
import { useLab } from "./useLab";
import { oncePerBrowser } from "./oncePerBrowser";
import { useTrainingNavigation } from "./useTrainingNavigation";

const ACTIVE_GAP_MS = 6000;
const DASH_SOUNDS: ReadonlySet<SoundName> = new Set([
  "dash",
  "backdash",
  "wave",
]);
const PRACTICE_SAVE_SECONDS = 10;

const createTrainer = () => {
  const settings = useSettings();
  const training = useTraining();
  const controllers = useControllers();
  const lab = useLab();
  const { state } = settings;
  const sound = new SoundEngine({ ...state.sound });

  const page = useTrainingNavigation();
  /** Bumped whenever the session changes, so computed values read it again. */
  const version = ref(0);
  /** Bumped about ten times a second while a replay or timer runs. */
  const pulse = ref(0);
  const player = shallowRef<ReplayPlayer | null>(null);
  const challenge = shallowRef<ChallengeRun | null>(null);
  const endurance = shallowRef<EnduranceRun | null>(null);
  const plan = shallowRef<PlanRun | null>(null);
  const chosenChallenge = ref<Challenge>(CHALLENGES[0]);
  const toast = ref<{ text: string; at: number } | null>(null);
  const lastRecording = shallowRef<Recording | null>(null);
  const wallHitAt = ref(-1e9);
  const strike = shallowRef<{
    verdict: RepResult["verdict"];
    at: number;
  } | null>(null);
  const tracker = reactive({ sideAttempts: 0, activeSeconds: 0 });
  let pendingRebuild = false;
  let lastInputAt = 0;
  let lastFrameAt = 0;
  let lastPulse = 0;
  let isChangePending = false;
  let wasRefusalShown = false;
  /** Drawings that follow the hands. They only listen. */
  const inputListeners = new Set<(event: RelEvent) => void>();
  /**
   * The chosen method. A lever or d-pad cannot hold left and right together, so there it gives way to one that works.
   * The device under the drawn hands decides, so the words and the hands always show the same method.
   */
  const wantedRouteId = computed(
    () =>
      state.routes[settings.technique.id] ??
      baseRouteId(methodsFor(settings.technique, state.character)[0].id),
  );
  const hasOpposites = computed(() =>
    canHoldOpposites(
      controllers.shownSetup.value.device,
      controllers.shownSetup.value.socd,
    ),
  );
  const routeId = computed(() => {
    const methods = methodsFor(settings.technique, state.character);
    const wanted = methods.find(
      (route) => baseRouteId(route.id) === wantedRouteId.value,
    );
    return wanted
      ? baseRouteId(
          routeForDevice(
            methods,
            wanted,
            controllers.shownSetup.value.device,
            controllers.shownSetup.value.socd,
          ).route.id,
        )
      : wantedRouteId.value;
  });
  const session = shallowRef<PracticeSession>(createSession());

  // Session

  function speedClassOf(config: SessionConfig): SpeedClass {
    if (!config.isTimed) return "untimed";
    return config.speed >= 0.999 ? "full" : "slow";
  }

  function poolFor(): Technique[] {
    const available = techniquesFor(state.character, settings.customTechniques);
    return available.filter(
      (item) => state.reactionPool.includes(item.id) && !item.scenario,
    );
  }

  function createSession(): PracticeSession {
    const { technique } = settings;
    const block = plan.value?.block;
    const isChallengeTimed =
      state.mode === "challenge" ? chosenChallenge.value.isTimed : null;
    const wantsReaction =
      state.mode === "reaction" ||
      (state.mode === "challenge" &&
        chosenChallenge.value.techniqueId === null);
    const mode: ModeId = wantsReaction
      ? "reaction"
      : state.mode === "custom" && block
        ? block.mode
        : state.mode;
    const isWrapper =
      mode === "challenge" || mode === "endurance" || mode === "custom";
    const isTimed =
      isChallengeTimed ?? (mode === "learn" ? false : state.isTimed);
    const config: SessionConfig = {
      technique,
      routeId: routeId.value,
      character: state.character,
      side: state.side,
      bindings: JSON.parse(
        JSON.stringify(controllers.bindingsWith(settings.bindings)),
      ) as SessionConfig["bindings"],
      setup: controllers.recordedSetup(),
      canHoldOpposites: hasOpposites.value,
      socd: state.socd,
      mode: isWrapper ? (isTimed ? "precision" : "rhythm") : mode,
      isTimed,
      speed: state.mode === "challenge" && isTimed ? 1 : state.speed,
      tolerance: state.tolerance,
      overlapMs: isTimed ? 0 : state.overlapMs,
      cancelWindow: [state.cancelFrom, state.cancelTo],
      stage: { mode: state.stageMode, metres: state.stageMetres },
      hasOpponent: state.hasOpponent,
      metronome: { ...state.metronome },
      hasCountdown: state.hasCountdown,
      scenario: { ...state.scenario },
      reactionPool: poolFor(),
    };
    return new PracticeSession(
      config,
      {
        onChange: notifyChange,
        onRep: handleRep,
        onRecording: handleRecording,
        onSound: (name, at, pan, cue) => {
          if (cue)
            sound.play(noteOf(cue.mask, cue.isAccent), at, pan, "metronome");
          // The thump of a dash is already part of its notes, so it only sounds by itself in free movement.
          else if (!DASH_SOUNDS.has(name) || session.value.runner === null)
            sound.play(name, at, pan);
        },
        onStep: (mask, isAccent) => {
          // With the beat on, the beat plays the notes.
          if (!config.metronome.isOn || !config.metronome.hasSound)
            sound.play(noteOf(mask, isAccent));
        },
        onInput: (event) =>
          inputListeners.forEach((listener) => listener(event)),
        onWall: () => {
          wallHitAt.value = performance.now();
          sound.play("hit");
          if (state.autoSide.mode !== "off" && state.stageMode !== "wallToWall")
            pendingRebuild = true;
        },
      },
      performance.now(),
    );
  }

  function notifyChange(): void {
    if (isChangePending) return;
    isChangePending = true;
    queueMicrotask(() => {
      isChangePending = false;
      version.value++;
    });
  }

  /** Makes a new session from the current settings, keeping the score when asked. */
  const rebuild = (
    options: { shouldKeepScore?: boolean; shouldRun?: boolean } = {},
  ): void => {
    const old = session.value;
    const wasRunning = old.isRunning;
    if (wasRunning) old.stop(performance.now());
    const next = createSession();
    if (options.shouldKeepScore) {
      Object.assign(next, {
        attempts: old.attempts,
        successes: old.successes,
        streak: old.streak,
        bestStreak: old.bestStreak,
        results: old.results,
        laps: old.laps,
        outcome: old.outcome,
      });
    }
    session.value = next;
    pendingRebuild = false;
    if (options.shouldRun ?? false) next.start(performance.now());
    notifyChange();
  };

  /** Practice fills the screen as soon as it starts. Leaving with Esc keeps it running in the window. */
  function fillScreen(): void {
    // Browsers only allow full screen after a key or a click, never after a button on a controller.
    if (!state.hasAutoFullscreen || controllers.source.value === "gamepad")
      return;
    void enterFullscreen().then((didEnter) => {
      if (didEnter || wasRefusalShown) return;
      wasRefusalShown = true;
      showToast("Full screen is blocked here");
    });
  }
  const switchFullscreen = async (): Promise<void> => {
    if (!(await toggleFullscreen())) showToast("Full screen is blocked here");
  };

  const start = (now = performance.now()): void => {
    sound.unlock();
    closeReplay();
    fillScreen();
    if (state.mode === "challenge")
      challenge.value = new ChallengeRun(chosenChallenge.value, state.side);
    if (state.mode === "endurance")
      endurance.value = new EnduranceRun(
        state.enduranceSeconds,
        now + (state.hasCountdown ? 1800 : 0),
      );
    if (state.mode === "custom" && plan.value?.isOver)
      startPlan(plan.value.plan);
    else {
      if (
        state.mode === "challenge" ||
        session.value.config.speed !== state.speed
      )
        rebuild();
      session.value.start(now);
    }
    lastInputAt = now;
    tracker.sideAttempts = 0;
    notifyChange();
  };

  const stop = (): void => {
    session.value.stop(performance.now());
    savePractice();
    notifyChange();
  };

  const toggle = (): void => {
    if (session.value.isRunning) stop();
    else start();
  };
  const restart = (): void => {
    closeReplay();
    session.value.restartAttempt();
    notifyChange();
  };

  // Results

  function handleRep(
    result: RepResult,
    technique: Technique,
    route: Route,
  ): void {
    const current = session.value;
    const { config } = current;
    const now = performance.now();
    if (result.electric) strike.value = { verdict: result.verdict, at: now };
    const attempt: AttemptRecord = {
      at: Date.now(),
      techniqueId: technique.id,
      routeId: baseRouteId(route.id),
      character: config.character,
      side: config.side,
      mode: state.mode,
      speedClass: speedClassOf(config),
      speed: config.speed,
      isOk: result.isOk,
      verdict: result.verdict,
      frames: result.frames,
      ms: Math.round(result.t - result.startT),
      ...(result.mistake
        ? {
            code: result.mistake.code,
            ...(result.mistake.input ? { input: result.mistake.input } : {}),
          }
        : {}),
      ...(result.electric ? { sync: result.electric.sync } : {}),
      ...(result.cancelFrame !== undefined
        ? { cancelFrame: result.cancelFrame }
        : {}),
      ...(result.distance !== undefined ? { distance: result.distance } : {}),
      ...(result.reactionMs !== undefined
        ? { reactionMs: Math.round(result.reactionMs) }
        : {}),
    };
    training.addAttempt(attempt);
    checkRecord(current, technique, speedClassOf(config));
    tracker.sideAttempts++;
    challenge.value?.rep(result, config.side);
    endurance.value?.rep(result);
    if (plan.value?.rep(result)) advancePlan();
    settleChallenge();
    adaptSpeed(current, result);
    if (
      state.autoSide.mode !== "off" &&
      tracker.sideAttempts >= state.autoSide.after
    )
      pendingRebuild = true;
    if (
      challenge.value?.wantedSide &&
      challenge.value.wantedSide !== state.side &&
      challenge.value.state === "running"
    ) {
      state.side = challenge.value.wantedSide;
      pendingRebuild = true;
    }
  }

  function handleRecording(recording: Recording): void {
    const plain = JSON.parse(JSON.stringify(recording)) as Recording;
    lastRecording.value = plain;
    training.addRecording(plain);
    const isGoalRunning =
      challenge.value !== null ||
      endurance.value !== null ||
      plan.value !== null;
    if (
      state.hasInstantReplay &&
      !isGoalRunning &&
      session.value.isRunning &&
      plain.marks.some((mark) => mark.result.mistake)
    )
      queueMicrotask(() => openReplay(plain));
    notifyChange();
  }

  function checkRecord(
    current: PracticeSession,
    technique: Technique,
    speedClass: SpeedClass,
  ): void {
    const key = `streak/${technique.id}/${current.config.side}/${speedClass}`;
    const best = state.bests[key] ?? 0;
    if (current.streak <= best) return;
    state.bests[key] = current.streak;
    if (best >= 5 && current.streak === best + 1) {
      sound.play("record");
      showToast(`New best streak on ${current.config.side.toUpperCase()}`);
    }
  }

  function settleChallenge(): void {
    const run = challenge.value;
    if (
      !run ||
      (run.state !== "won" && run.state !== "lost") ||
      !session.value.isRunning
    )
      return;
    const key = `challenge/${run.challenge.id}`;
    if (run.score > (state.bests[key] ?? 0)) state.bests[key] = run.score;
    if (run.state === "won") {
      state.bests[`${key}/won`] = 1;
      sound.play("win");
    }
    queueMicrotask(stop);
  }

  function adaptSpeed(current: PracticeSession, result: RepResult): void {
    const { isOn, after, step, minAccuracy } = state.autoSpeed;
    if (!isOn || state.mode === "challenge") return;
    const recent = current.results.slice(-10);
    const accuracy = recent.filter((item) => item.isOk).length / recent.length;
    const isReady =
      result.isOk && current.streak > 0 && current.streak % after === 0;
    const isStruggling = recent.length === 10 && accuracy < minAccuracy;
    const next = isReady
      ? state.speed + step
      : isStruggling
        ? state.speed - step
        : state.speed;
    const speed = Math.round(Math.max(0.1, Math.min(1.2, next)) * 100) / 100;
    if (speed === state.speed) return;
    showToast(
      speed > state.speed
        ? `Speed up to ${Math.round(speed * 100)}%`
        : `Slower now, ${Math.round(speed * 100)}%`,
    );
    state.speed = speed;
    current.results = [];
    pendingRebuild = true;
  }

  /** Side and speed changes wait until the hands are off the keys. */
  function applyPending(): void {
    const current = session.value;
    if (!pendingRebuild || !current.isRunning || current.mask !== 0) return;
    if (
      state.autoSide.mode !== "off" &&
      (tracker.sideAttempts >= state.autoSide.after ||
        performance.now() - wallHitAt.value < 4000)
    ) {
      state.side = nextSide();
      tracker.sideAttempts = 0;
      wallHitAt.value = -1e9;
      showToast(`Now on ${state.side.toUpperCase()}`);
    }
    rebuild({ shouldKeepScore: true, shouldRun: true });
  }

  function nextSide(): Side {
    const other: Side = state.side === "p1" ? "p2" : "p1";
    if (state.autoSide.mode === "random")
      return Math.random() < 0.5 ? state.side : other;
    if (state.autoSide.mode !== "weak") return other;
    const rate = (side: Side): number =>
      summarise(
        filterAttempts(training.attempts, {
          techniqueId: settings.technique.id,
          side,
        }).slice(-40),
      ).accuracy ?? 0;
    return rate("p1") <= rate("p2") ? "p1" : "p2";
  }

  // Choices

  const loadTechnique = (
    id: string,
    options: {
      mode?: ModeId;
      isTimed?: boolean;
      speed?: number;
      side?: Side;
      routeId?: string;
      shouldStay?: boolean;
    } = {},
  ): void => {
    const technique = techniqueById(id, settings.customTechniques);
    if (technique && !technique.characters.includes(state.character))
      state.character = technique.characters[0];
    state.techniqueId = id;
    if (options.mode) state.mode = options.mode;
    if (options.isTimed !== undefined) state.isTimed = options.isTimed;
    if (options.speed) state.speed = options.speed;
    if (options.side) state.side = options.side;
    if (options.routeId) state.routes[id] = options.routeId;
    if (state.mode === "custom" || state.mode === "challenge")
      state.mode = "rhythm";
    endGoals();
    if (!options.shouldStay) page.value = "practice";
    closeReplay();
    rebuild();
  };

  const setMode = (mode: ModeId): void => {
    state.mode = mode;
    const { defaultTiming } = MODE_INFO[mode];
    if (defaultTiming !== null) state.isTimed = defaultTiming;
    if (mode !== "custom") plan.value = null;
    if (mode === "challenge") chooseChallenge(chosenChallenge.value);
    else {
      challenge.value = null;
      endurance.value = null;
    }
  };

  const switchSide = (): void => {
    state.side = state.side === "p1" ? "p2" : "p1";
  };

  function endGoals(): void {
    challenge.value = null;
    endurance.value = null;
    plan.value = null;
  }

  const chooseChallenge = (item: Challenge): void => {
    chosenChallenge.value = item;
    state.mode = "challenge";
    if (item.techniqueId) state.techniqueId = item.techniqueId;
    if (item.characters && !item.characters.includes(state.character))
      state.character = item.characters[0];
    endGoals();
    challenge.value = new ChallengeRun(item, state.side);
    rebuild();
  };

  // Plans

  const applyBlock = (block: PlanBlock): void => {
    state.techniqueId = block.techniqueId;
    if (!settings.available.some((item) => item.id === block.techniqueId)) {
      const technique = techniqueById(
        block.techniqueId,
        settings.customTechniques,
      );
      if (technique) state.character = technique.characters[0];
    }
    state.isTimed =
      block.isTimed ?? MODE_INFO[block.mode].defaultTiming ?? false;
    if (block.speed) state.speed = block.speed;
    if (block.side === "switch") state.side = state.side === "p1" ? "p2" : "p1";
    else if (block.side) state.side = block.side;
    state.metronome.isOn = block.hasMetronome ?? false;
  };
  function startPlan(chosen: Plan): void {
    sound.unlock();
    closeReplay();
    fillScreen();
    endGoals();
    state.mode = "custom";
    plan.value = new PlanRun(
      JSON.parse(JSON.stringify(chosen)) as Plan,
      performance.now(),
    );
    applyBlock(plan.value.block);
    page.value = "practice";
    rebuild({ shouldRun: true });
  }
  function advancePlan(): void {
    const run = plan.value;
    if (!run) return;
    run.next(performance.now());
    sound.play(run.isOver ? "win" : "go");
    if (run.isOver) {
      state.finishedPlans[run.plan.id] = Date.now();
      queueMicrotask(stop);
      return;
    }
    applyBlock(run.block);
    showToast(
      run.block.isRest ? "Rest your hands" : `Next: ${settings.technique.name}`,
    );
    queueMicrotask(() => rebuild({ shouldRun: true }));
  }

  // Replay

  /** `shouldStay` keeps the page that is open, for the lab. */
  const openReplay = (recording: Recording, shouldStay = false): void => {
    if (session.value.isRunning) stop();
    try {
      const next = new ReplayPlayer(buildReplay(recording));
      next.rate = state.replayRate;
      next.shouldPauseOnMistake = state.shouldPauseOnMistake;
      next.isPlaying = true;
      player.value = next;
      if (!shouldStay) page.value = "practice";
    } catch {
      showToast("That replay could not be opened");
    }
    notifyChange();
  };
  /** The same recording in the Controller Lab, with both pairs of hands. */
  const openHands = (recording?: Recording): void => {
    if (recording) openReplay(recording, true);
    state.lab.mode = "compare";
    page.value = "lab";
  };
  const replayLast = (): void => {
    if (session.value.isRunning) stop();
    const recording = lastRecording.value ?? training.recordings[0];
    if (recording) openReplay(recording);
    else showToast("Nothing recorded yet");
  };
  function closeReplay(): void {
    if (!player.value) return;
    player.value = null;
    notifyChange();
  }
  const touchReplay = (action: (current: ReplayPlayer) => void): void => {
    if (!player.value) return;
    action(player.value);
    pulse.value++;
  };

  // Coaching

  const coachContext = computed<CoachContext>(() => ({
    bindings: controllers.bindingsWith(settings.bindings),
    side: state.side,
    technique: settings.technique,
    mover: moverOf(controllers.playSetup.value.device),
  }));
  const replayContext = computed<CoachContext>(() => {
    const recording = player.value?.replay.recording;
    return recording
      ? {
          bindings: recording.bindings,
          side: recording.side,
          technique: recording.technique,
          mover: moverOf(lab.setupForRecording(recording).device),
        }
      : coachContext.value;
  });
  const adviceFor = (
    result: RepResult,
    context: CoachContext = coachContext.value,
  ): Advice =>
    result.mistake ? explain(result.mistake, context) : praise(result, context);
  const practiseMistake = (result: RepResult): void => {
    if (!result.mistake) return;
    const action = drillFor(result.mistake.code, settings.technique.id);
    loadTechnique(action.techniqueId, {
      mode: action.mode as ModeId,
      isTimed: action.isTimed,
      speed: action.speed,
    });
    showToast(`Loaded: ${settings.technique.name}`);
  };

  const status = computed<ModeStatus | null>(() => {
    void version.value;
    void pulse.value;
    if (plan.value) return plan.value.status;
    if (state.mode === "challenge" && challenge.value)
      return challenge.value.status;
    if (state.mode === "endurance" && endurance.value)
      return endurance.value.status;
    return session.value.status;
  });

  // Clock

  function savePractice(): void {
    if (tracker.activeSeconds < 1) return;
    training.addPractice(Math.round(tracker.activeSeconds));
    tracker.activeSeconds = 0;
  }

  /** Call once per animation frame, before drawing. */
  const frame = (now: number): void => {
    const elapsed = Math.min(250, now - lastFrameAt);
    lastFrameAt = now;
    const current = session.value;
    if (player.value) {
      if (player.value.isPlaying) {
        const didHitMistake = player.value.advance(elapsed);
        if (didHitMistake) sound.play("wrong");
        // The clock stops here, so the panels need one last look.
        if (!player.value.isPlaying) pulse.value++;
      }
    } else current.update(now);
    if (current.isRunning) {
      if (challenge.value?.state === "ready" && current.mask !== 0)
        challenge.value.begin(now);
      challenge.value?.tick(now, current.travelled);
      settleChallenge();
      endurance.value?.tick(now);
      if (endurance.value?.isOver && current.isRunning) {
        sound.play("win");
        stop();
      }
      if (plan.value?.tick(now)) advancePlan();
      applyPending();
      if (now - lastInputAt < ACTIVE_GAP_MS)
        tracker.activeSeconds += elapsed / 1000;
      if (tracker.activeSeconds >= PRACTICE_SAVE_SECONDS) savePractice();
    }
    const isLive = player.value?.isPlaying || current.isRunning;
    if (isLive && now - lastPulse > (player.value ? 32 : 100)) {
      lastPulse = now;
      pulse.value++;
    }
  };

  /** A gameplay key or a touch on the on-screen keys. The first press starts practice and already counts. */
  const press = (code: string, t: number): void => {
    sound.unlock();
    if (!session.value.isRunning) start(t);
    noteInput(t);
    session.value.keyDown(code, t);
  };

  /** Several devices can play at once, so a release only counts for what is really held. */
  const release = (code: string, t: number): void =>
    session.value.keyUp(code, t);

  /** The controller was unplugged: nothing stays held, and the half-finished attempt is not kept. */
  const loseController = (name: string): void => {
    session.value.abandon(performance.now());
    if (session.value.isRunning) stop();
    showToast(`${name} disconnected. Everything was let go.`);
  };

  const noteInput = (t: number): void => {
    lastInputAt = t;
  };

  function showToast(text: string): void {
    toast.value = { text, at: Date.now() };
  }

  watch(routeId, (id) => {
    if (id === wantedRouteId.value) return;
    const name =
      methodsFor(settings.technique, state.character).find(
        (route) => baseRouteId(route.id) === id,
      )?.name ?? "Another method";
    const reason = `The method is now "${name}", because this controller cannot hold left and right together.`;
    // Said together with the news that the controller is there.
    showToast(
      toast.value && Date.now() - toast.value.at < 300
        ? `${toast.value.text}. ${reason}`
        : reason,
    );
  });
  // Any setting that shapes a session takes effect at once.
  watch(
    () => [
      state.character,
      state.side,
      state.techniqueId,
      routeId.value,
      state.mode,
      state.isTimed,
      state.tolerance,
      state.overlapMs,
      state.cancelFrom,
      state.cancelTo,
      state.socd,
      hasOpposites.value,
      state.hasCountdown,
      JSON.stringify(state.metronome),
      JSON.stringify(state.scenario),
      state.reactionPool.join(),
      JSON.stringify(controllers.bindingsWith(settings.bindings)),
      JSON.stringify(state.customDrills),
    ],
    () => {
      const current = session.value;
      const isSame =
        current.config.technique.id === settings.technique.id &&
        current.config.side === state.side &&
        current.config.character === state.character &&
        plan.value !== null;
      if (isSame && current.isRunning) return;
      rebuild({ shouldRun: current.isRunning && state.mode !== "challenge" });
    },
    { flush: "sync" },
  );
  // Walls can come and go in the middle of a run, so the score stays.
  watch(
    () => [state.stageMode, state.stageMetres, state.hasOpponent],
    () =>
      rebuild({ shouldKeepScore: true, shouldRun: session.value.isRunning }),
    { flush: "sync" },
  );
  let speedTimer: ReturnType<typeof setTimeout> | undefined;
  watch(
    () => state.speed,
    (speed) => {
      if (session.value.config.speed === speed || pendingRebuild) return;
      clearTimeout(speedTimer);
      speedTimer = setTimeout(() => {
        if (session.value.config.speed !== state.speed)
          rebuild({
            shouldKeepScore: true,
            shouldRun: session.value.isRunning,
          });
      }, 120);
    },
  );
  watch(
    () => ({ ...state.sound }),
    (levels) => sound.setLevels(levels),
  );

  return {
    page,
    version,
    pulse,
    session,
    routeId,
    hasOpposites,
    player,
    challenge,
    endurance,
    plan,
    chosenChallenge,
    toast,
    lastRecording,
    wallHitAt,
    strike,
    status,
    sound,
    coachContext,
    replayContext,
    start,
    stop,
    toggle,
    restart,
    rebuild,
    setMode,
    switchSide,
    loadTechnique,
    chooseChallenge,
    startPlan,
    openReplay,
    replayLast,
    openHands,
    closeReplay,
    touchReplay,
    adviceFor,
    practiseMistake,
    frame,
    press,
    release,
    loseController,
    inputListeners,
    showToast,
    switchFullscreen,
    endGoals,
    advancePlan,
  };
};

export type Trainer = ReturnType<typeof createTrainer>;
/** One trainer for the whole app. */
export const useTrainer = oncePerBrowser(
  "The trainer",
  createTrainer,
  (trainer) => {
    if (trainer.session.value.isRunning) trainer.stop();
    trainer.sound.dispose();
  },
);
