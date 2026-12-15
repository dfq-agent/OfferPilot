export const CODING_UNLOCK_MIN_ROUND = 2;
export const CODING_UNLOCK_MIN_SCORE = 70;

export interface RadarScore {
  depth: number;
  principle: number;
  edgeCase: number;
  clarity: number;
}

export type AvatarEmotion = 'neutral' | 'approving' | 'probing' | 'strict';

export type RouteBranch =
  | 'deep_dive_probe'
  | 'remedial_probe'
  | 'coding_gate_pass'
  | 'coding_review'
  | 'soft_wrap_up';

export interface CodingGateStatus {
  unlocked: boolean;
  avgScore: number;
  minScore: number;
  minRound: number;
  currentRound: number;
  scoreGap: number;
  roundsRemaining: number;
  reason: string;
}

export interface AgentHandoffMessage {
  from: string;
  to: string;
  intent: 'score' | 'gate_pass' | 'gate_hold' | 'directive' | 'avatar_emotion' | 'evidence';
  message: string;
  timestamp: string;
}

export interface AgentTraceStep {
  node: string;
  roleLabel: string;
  status: 'ok' | 'fallback';
  durationMs: number;
  detail: string;
  timestamp: string;
}

export interface DebriefReport {
  overallScore: number;
  verdict: string;
  strengths: string[];
  weaknesses: string[];
  questionReviews: Array<{
    topic: string;
    candidatePerformance: string;
    idealAnswer: string;
  }>;
  resumePatchTips: string[];
  studyPlan7Days: string[];
}

export function computeRadarAverage(radar: RadarScore): number {
  return Math.round((radar.depth + radar.principle + radar.edgeCase + radar.clarity) / 4);
}

export function evaluateCodingGate(params: {
  stage: string;
  roundCount: number;
  radar: RadarScore;
}): CodingGateStatus {
  const avgScore = computeRadarAverage(params.radar);
  const scoreGap = Math.max(0, CODING_UNLOCK_MIN_SCORE - avgScore);
  const roundsRemaining = Math.max(0, CODING_UNLOCK_MIN_ROUND - params.roundCount);
  const alreadyUnlocked =
    params.stage === 'coding' ||
    params.stage === 'completed' ||
    (params.roundCount >= CODING_UNLOCK_MIN_ROUND && avgScore >= CODING_UNLOCK_MIN_SCORE);

  let reason = '';
  if (params.stage === 'coding' || params.stage === 'completed') {
    reason = '已进入代码手撕考核阶段';
  } else if (alreadyUnlocked) {
    reason = `项目深挖达标（第 ${params.roundCount} 轮 · 均分 ${avgScore} ≥ ${CODING_UNLOCK_MIN_SCORE}），已自动解锁代码考场`;
  } else if (roundsRemaining > 0 && scoreGap > 0) {
    reason = `还需完成 ${roundsRemaining} 轮深挖且均分提升 ${scoreGap} 分（目标 ≥ ${CODING_UNLOCK_MIN_SCORE}）即可解锁算法手撕`;
  } else if (roundsRemaining > 0) {
    reason = `当前均分 ${avgScore} 已达标，再完成 ${roundsRemaining} 轮项目追问即自动解锁代码考场`;
  } else {
    reason = `当前综合均分 ${avgScore} 分，还差 ${scoreGap} 分（需 ≥ ${CODING_UNLOCK_MIN_SCORE} 分）解锁代码手撕；请补充原理与边界细节`;
  }

  return {
    unlocked: alreadyUnlocked,
    avgScore,
    minScore: CODING_UNLOCK_MIN_SCORE,
    minRound: CODING_UNLOCK_MIN_ROUND,
    currentRound: params.roundCount,
    scoreGap,
    roundsRemaining,
    reason,
  };
}
