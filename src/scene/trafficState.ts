/** 真实涩谷全向十字路口（Scramble Crossing）带全红清场缓冲的三相位交通状态机 */
export type TrafficPhaseId = 'scramble' | 'scramble_clear' | 'ew_cars' | 'all_red_1' | 'ns_cars' | 'all_red_2';

export interface TrafficState {
  phase: TrafficPhaseId;
  /** 当前相位已持续时间（秒） */
  phaseTime: number;
  /** 行人是否允许踏入斑马线 */
  pedWalkGreen: boolean;
  /** 行人绿灯是否处于末尾闪烁清场阶段 */
  pedFlashing: boolean;
  /** 东西向车辆是否绿灯通行 */
  ewCarGreen: boolean;
  /** 东西向是否黄灯警示 */
  ewCarYellow: boolean;
  /** 南北向车辆是否绿灯通行 */
  nsCarGreen: boolean;
  /** 南北向是否黄灯警示 */
  nsCarYellow: boolean;
  /** 斑马线内是否已有车辆通行安全净空 */
  intersectionClearForCars: boolean;
}

/**
 * 42.0 秒真实涩谷全向路口循环（含充足行人清场与双段全红净空，杜绝车滞留路口与人车互撞！）：
 * -  0.0 ~ 13.0s : 全向行人绿灯（四向车全部刹停，5 条斑马线撑伞人潮交错通行）
 * - 13.0 ~ 19.5s : 6.5s 行人闪烁清场（新到行人路边停步，路口内行人加速净空）
 * - 19.5 ~ 27.5s : 东西向车流绿灯（25.5 ~ 27.5s 黄灯警示）
 * - 27.5 ~ 29.5s : 2.0s 全红清空路口（防止东西车与南北车冲突）
 * - 29.5 ~ 37.5s : 南北向车流绿灯（35.5 ~ 37.5s 黄灯警示）
 * - 37.5 ~ 42.0s : 4.5s 全红清空路口（确保绿灯末越线车 100% 驶离全向斑马线后再切行人绿灯）
 */
export function computeTrafficState(elapsed: number): TrafficState {
  const cycle = 42.0;
  const t = elapsed % cycle;

  if (t < 13.0) {
    return {
      phase: 'scramble',
      phaseTime: t,
      pedWalkGreen: true,
      pedFlashing: false,
      ewCarGreen: false,
      ewCarYellow: false,
      nsCarGreen: false,
      nsCarYellow: false,
      intersectionClearForCars: false,
    };
  }
  if (t < 19.5) {
    return {
      phase: 'scramble_clear',
      phaseTime: t - 13.0,
      pedWalkGreen: false,
      pedFlashing: true,
      ewCarGreen: false,
      ewCarYellow: false,
      nsCarGreen: false,
      nsCarYellow: false,
      intersectionClearForCars: false,
    };
  }
  if (t < 27.5) {
    const pt = t - 19.5;
    const isYellow = pt >= 6.0;
    return {
      phase: 'ew_cars',
      phaseTime: pt,
      pedWalkGreen: false,
      pedFlashing: false,
      ewCarGreen: !isYellow,
      ewCarYellow: isYellow,
      nsCarGreen: false,
      nsCarYellow: false,
      intersectionClearForCars: pt >= 0.4 && !isYellow,
    };
  }
  if (t < 29.5) {
    return {
      phase: 'all_red_1',
      phaseTime: t - 27.5,
      pedWalkGreen: false,
      pedFlashing: false,
      ewCarGreen: false,
      ewCarYellow: false,
      nsCarGreen: false,
      nsCarYellow: false,
      intersectionClearForCars: false,
    };
  }
  if (t < 37.5) {
    const pt = t - 29.5;
    const isYellow = pt >= 6.0;
    return {
      phase: 'ns_cars',
      phaseTime: pt,
      pedWalkGreen: false,
      pedFlashing: false,
      ewCarGreen: false,
      ewCarYellow: false,
      nsCarGreen: !isYellow,
      nsCarYellow: isYellow,
      intersectionClearForCars: pt >= 0.4 && !isYellow,
    };
  }
  return {
    phase: 'all_red_2',
    phaseTime: t - 37.5,
    pedWalkGreen: false,
    pedFlashing: false,
    ewCarGreen: false,
    ewCarYellow: false,
    nsCarGreen: false,
    nsCarYellow: false,
    intersectionClearForCars: false,
  };
}
