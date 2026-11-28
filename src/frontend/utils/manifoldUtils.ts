import type { SubjectDataPoint } from "../../backend/models";
import type { SubjectPoint, VisualColorToken } from "../types/admin";

/**
 * Spec §7.4: 双变量色彩映射纯函数
 * Hue 表达决策偏向倾角 Bias (冷暖双极流向)
 * Saturation, Alpha & Glow 表达信息觅食弹性 IVE (能量充盈度)
 */
export function computeMultivariateColor(
  bias: number, // [-1.0, 1.0], 决策倾角
  ive: number   // [0.0, 1.0], 信息觅食杠杆
): VisualColorToken {
  // 1. 计算色相 Hue (Bias 驱动: 冰蓝 205° -> 翡翠绿 155° -> 炽橙红 15°)
  let hue = 155;
  if (bias < -0.12) {
    const t = Math.min(1.0, Math.max(0.0, (-bias - 0.12) / 0.25));
    hue = Math.round(155 + t * 50); // 155° -> 205°
  } else if (bias > 0.12) {
    const t = Math.min(1.0, Math.max(0.0, (bias - 0.12) / 0.25));
    hue = Math.round(155 - t * 140); // 155° -> 15°
  }

  // 2. 计算饱和度 Saturation 与亮度 Lightness (IVE 驱动)
  const clampedIve = Math.min(1.0, Math.max(0.0, ive));
  const saturation = Math.round(40 + clampedIve * 60); // 40% ~ 100%
  const lightness = Math.round(50 + clampedIve * 10);   // 50% ~ 60%

  // 3. 计算约束透明度 Alpha (IVE 驱动，设立 0.45 保底，杜绝隐形)
  const alpha = (0.45 + clampedIve * 0.55).toFixed(2); // 0.45 ~ 1.00

  // 4. 高杠杆外发光辉光 (IVE >= 0.70 激活)
  const isHighLeverage = clampedIve >= 0.70;
  const boxShadow = isHighLeverage
    ? `0 0 10px hsla(${hue}, ${saturation}%, ${lightness}%, 0.8)`
    : "none";

  return {
    backgroundColor: `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha})`,
    borderColor: `hsla(${hue}, ${saturation}%, ${Math.min(90, lightness + 20)}%, 0.9)`,
    boxShadow,
    hue,
  };
}

/**
 * 计算极坐标扇面路径 (SVG Path)
 */
export function getSectorAnnulusPath(
  startDeg: number,
  endDeg: number,
  rInner: number,
  rOuter: number,
  cx: number = 440,
  cy: number = 280
): string {
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const radStart = toRad(startDeg);
  const radEnd = toRad(endDeg);

  const x1 = cx + rInner * Math.cos(radStart);
  const y1 = cy + rInner * Math.sin(radStart);
  const x2 = cx + rOuter * Math.cos(radStart);
  const y2 = cy + rOuter * Math.sin(radStart);

  const x3 = cx + rOuter * Math.cos(radEnd);
  const y3 = cy + rOuter * Math.sin(radEnd);
  const x4 = cx + rInner * Math.cos(radEnd);
  const y4 = cy + rInner * Math.sin(radEnd);

  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x3.toFixed(1)} ${y3.toFixed(1)} L ${x4.toFixed(1)} ${y4.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
}

/**
 * 格式化数值展示
 */
export function formatBias(bias: number): string {
  return bias > 0 ? `+${bias}` : `${bias}`;
}

/**
 * 计算两人之间的归一化 4D 元认知流形欧氏距离 (0 ~ ~1.05)
 * 向量维度: [d_star (0~1), m_ratio (0~2.5), calibration_bias (-1~1), ive (0~1)]
 */
export function computeCognitiveDistance(
  v1: [number, number, number, number] | number[] = [0.5, 0.9, 0.0, 0.5],
  v2: [number, number, number, number] | number[] = [0.5, 0.9, 0.0, 0.5]
): number {
  if (!v1 || !v2) return 0;

  const dStar1 = v1[0] ?? 0.5;
  const dStar2 = v2[0] ?? 0.5;
  const diffDStar = Math.abs(dStar1 - dStar2);

  const mRatio1 = Math.max(0, Math.min(2.5, v1[1] ?? 0.9));
  const mRatio2 = Math.max(0, Math.min(2.5, v2[1] ?? 0.9));
  const diffMRatio = Math.abs(mRatio1 - mRatio2) / 2.0;

  const bias1 = Math.max(-1, Math.min(1, v1[2] ?? 0.0));
  const bias2 = Math.max(-1, Math.min(1, v2[2] ?? 0.0));
  const diffBias = Math.abs(bias1 - bias2) / 2.0;

  const ive1 = Math.max(0, Math.min(1, v1[3] ?? 0.5));
  const ive2 = Math.max(0, Math.min(1, v2[3] ?? 0.5));
  const diffIve = Math.abs(ive1 - ive2);

  return Math.sqrt(
    (Math.pow(diffDStar, 2) + Math.pow(diffMRatio, 2) + Math.pow(diffBias, 2) + Math.pow(diffIve, 2)) / 4
  );
}

/**
 * 计算两人之间的四维元认知流形契合度/相似度百分比 (0 ~ 100%)
 * 向量维度: [d_star (0~1), m_ratio (0~2), calibration_bias (-1~1), ive (0~1)]
 */
export function computeCognitiveSimilarity(
  v1: [number, number, number, number] | number[] = [0.5, 0.9, 0.0, 0.5],
  v2: [number, number, number, number] | number[] = [0.5, 0.9, 0.0, 0.5]
): number {
  if (!v1 || !v2) return 100;
  const normalizedDistance = computeCognitiveDistance(v1, v2);
  return Math.round(Math.max(0, Math.min(100, (1 - normalizedDistance) * 100)));
}

/**
 * 根据目标点及其近邻的屏幕投影坐标，计算保持宽高比的局部聚焦 SVG viewBox
 */
export function computeFocusedViewBox(
  points: Array<{ x: number; y: number; isTarget?: boolean }>,
  canvasWidth: number = 880,
  canvasHeight: number = 560,
  minWidth: number = 320
): string {
  if (!points || points.length === 0) {
    return `0 0 ${canvasWidth} ${canvasHeight}`;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  let targetPt: { x: number; y: number } | undefined;

  for (const pt of points) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    sumX += pt.x;
    sumY += pt.y;
    if (pt.isTarget) targetPt = pt;
  }

  if (!Number.isFinite(minX)) {
    return `0 0 ${canvasWidth} ${canvasHeight}`;
  }

  const aspect = canvasWidth / canvasHeight;
  const padX = 76;
  const padY = 56;
  const rawW = Math.max(minWidth, maxX - minX + padX * 2);
  const rawH = Math.max(minWidth / aspect, maxY - minY + padY * 2);

  let vw = Math.max(rawW, rawH * aspect);
  let vh = vw / aspect;
  if (vw >= canvasWidth || vh >= canvasHeight) {
    vw = canvasWidth;
    vh = canvasHeight;
  }

  const centerX = targetPt ? targetPt.x * 0.4 + ((minX + maxX) / 2) * 0.6 : sumX / points.length;
  const centerY = targetPt ? targetPt.y * 0.4 + ((minY + maxY) / 2) * 0.6 : sumY / points.length;

  const vx = Math.max(0, Math.min(canvasWidth - vw, centerX - vw / 2));
  const vy = Math.max(0, Math.min(canvasHeight - vh, centerY - vh / 2));

  return `${Math.round(vx)} ${Math.round(vy)} ${Math.round(vw)} ${Math.round(vh)}`;
}

/**
 * 将后端 SubjectDataPoint 规范化为前端渲染用的 SubjectPoint（消除强制类型断言）
 */
export function toSubjectPoint(src: SubjectDataPoint): SubjectPoint {
  const m = src.metrics;
  const dStar = src.d_star ?? m.d_star ?? 0.5;
  const mRatio = src.m_ratio ?? m.m_ratio ?? 0.9;
  const bias = src.calibration_bias ?? m.calibration_bias ?? 0.0;
  const ive = src.ive ?? m.ive ?? 0.5;

  return {
    ...src,
    first_order_accuracy: src.first_order_accuracy ?? m.first_order_accuracy ?? 0.7,
    second_order_accuracy: src.second_order_accuracy ?? m.second_order_accuracy ?? 0.7,
    d_prime: src.d_prime ?? m.d_prime ?? 1.2,
    meta_d_prime: src.meta_d_prime ?? m.meta_d_prime ?? 1.1,
    m_ratio: mRatio,
    calibration_bias: bias,
    d_star: dStar,
    ive,
    cognitive_manifold_vector: src.cognitive_manifold_vector ?? [dStar, mRatio, bias, ive],
  };
}

/**
 * 在可视化主体列表中定位当前聚焦目标主体
 */
export function resolveFocusSubject(
  subjects: SubjectPoint[],
  focusSessionId?: string
): SubjectPoint | null {
  if (!focusSessionId) return subjects.find((s) => s.is_current) || null;
  return subjects.find((s) => s.id === focusSessionId) || null;
}

