/**
 * Avatar & Medal Vector/Bitmap Export Engine (avatarExport.ts)
 *
 * Provides pure client-side high-resolution PNG and standalone SVG export
 * with active theme color tokens (Playful Dopamine light / Acid Cyber dark)
 * baked inline so exported files match the active UI without host stylesheets.
 */

import {
  getAvatarThemeTokens,
  normalizeQuadrantCode,
  type CanonicalQuadrantCode,
} from "./avatarTraits";

export type ExportThemeMode = "light" | "dark";

export interface SvgExportOptions {
  theme?: ExportThemeMode;
  quadrantCode?: string;
  width?: number;
  height?: number;
}

function resolveSvgElement(
  svgElementOrSelector: SVGSVGElement | string
): SVGSVGElement | null {
  if (typeof svgElementOrSelector === "string") {
    if (typeof document === "undefined") return null;
    return document.querySelector(svgElementOrSelector);
  }
  return svgElementOrSelector ?? null;
}

function triggerDownload(href: string, filename: string): void {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

async function withSvgBlobUrl<T>(
  svgXml: string,
  fn: (blobUrl: string) => Promise<T>
): Promise<T> {
  const svgBlob = new Blob([svgXml], { type: "image/svg+xml;charset=utf-8" });
  const blobUrl = URL.createObjectURL(svgBlob);
  try {
    return await fn(blobUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function detectActiveAvatarTheme(
  svgEl?: SVGSVGElement | null,
  explicitTheme?: ExportThemeMode
): ExportThemeMode {
  if (explicitTheme === "light" || explicitTheme === "dark") {
    return explicitTheme;
  }

  if (svgEl) {
    if (
      svgEl.classList?.contains("theme-dark") ||
      svgEl.getAttribute?.("data-theme") === "dark"
    ) {
      return "dark";
    }
    if (
      svgEl.classList?.contains("theme-light") ||
      svgEl.getAttribute?.("data-theme") === "light"
    ) {
      return "light";
    }
  }

  if (typeof document !== "undefined" && document.documentElement) {
    const root = document.documentElement;
    if (
      root.classList?.contains("dark") ||
      root.getAttribute?.("data-theme") === "dark"
    ) {
      return "dark";
    }
  }

  return "light";
}

export function computeExportDimensions(
  viewBox: string | null | undefined,
  maxDimension: number = 1024
): { width: number; height: number } {
  const safeMax = Number.isFinite(maxDimension) && maxDimension > 0 ? maxDimension : 1024;
  if (!viewBox) {
    return { width: safeMax, height: safeMax };
  }
  const parts = viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || !Number.isFinite(parts[2]) || !Number.isFinite(parts[3]) || parts[2] <= 0 || parts[3] <= 0) {
    return { width: safeMax, height: safeMax };
  }
  const [, , vw, vh] = parts;
  if (vw >= vh) {
    return {
      width: safeMax,
      height: Math.max(1, Math.round((safeMax * vh) / vw)),
    };
  }
  return {
    width: Math.max(1, Math.round((safeMax * vw) / vh)),
    height: safeMax,
  };
}

/**
 * Bakes active light/dark theme tokens directly into an SVG XML string,
 * removing host-document selector dependencies (`html.dark`, `:host-context`)
 * and resolving CSS custom property `var(--...)` references inline.
 */
export function bakeThemeIntoSvgString(
  svgXml: string,
  options: SvgExportOptions = {}
): string {
  const mode: ExportThemeMode = options.theme === "dark" ? "dark" : "light";

  const archMatch = svgXml.match(/data-archetype="([^"]+)"/);
  const quad: CanonicalQuadrantCode = normalizeQuadrantCode(
    options.quadrantCode || archMatch?.[1]
  );
  const tokens = getAvatarThemeTokens(quad, mode);

  let result = svgXml;

  // Strip host-dependent dark selectors so standalone SVG never references html.dark
  result = result.replace(
    /:host-context\(html\.dark\)\s+[^,{]+,\s*html\.dark\s+[^,{]+,\s*/g,
    ""
  );

  // Replace CSS custom property declarations inside <style> blocks
  result = result.replace(
    /(--[a-z0-9-]+)\s*:\s*[^;]+;/gi,
    (full, tokenName: string) => {
      const resolved = (tokens as unknown as Record<string, string>)[tokenName];
      return resolved ? `${tokenName}: ${resolved};` : full;
    }
  );

  // Resolve all var(--token) references directly in attributes and CSS rules
  result = result.replace(/var\((--[a-z0-9-]+)\)/gi, (full, tokenName: string) => {
    const resolved = (tokens as unknown as Record<string, string>)[tokenName];
    return resolved ?? full;
  });

  // Normalize root <svg ...> attributes (xmlns, class, data-exported-theme, optional width/height)
  result = result.replace(/<svg\b([^>]*)>/, (_match, rawAttrs: string) => {
    let attrs = rawAttrs;

    if (!/\bxmlns=/.test(attrs)) {
      attrs += ' xmlns="http://www.w3.org/2000/svg"';
    }

    if (/\bclass="([^"]*)"/.test(attrs)) {
      attrs = attrs.replace(/\bclass="([^"]*)"/, (_m, cls: string) => {
        const cleaned = cls
          .split(/\s+/)
          .filter((c) => c && c !== "theme-auto" && c !== "theme-light" && c !== "theme-dark");
        cleaned.push(`theme-${mode}`);
        return `class="${cleaned.join(" ")}"`;
      });
    } else {
      attrs += ` class="composite-avatar-engine theme-${mode}"`;
    }

    attrs = attrs.replace(/\s+data-exported-theme="[^"]*"/g, "");
    attrs = attrs.replace(/\s+data-theme="[^"]*"/g, "");
    attrs += ` data-theme="${mode}" data-exported-theme="${mode}"`;

    if (options.width && options.height) {
      attrs = attrs.replace(/\s+(?:width|height)="[^"]*"/g, "");
      attrs += ` width="${options.width}px" height="${options.height}px"`;
    }

    return `<svg${attrs}>`;
  });

  return result;
}

export function serializeStandaloneSvg(
  svgEl: SVGSVGElement,
  options: SvgExportOptions = {}
): string {
  const activeTheme = detectActiveAvatarTheme(svgEl, options.theme);
  const quad = options.quadrantCode || svgEl.getAttribute("data-archetype") || undefined;
  const clonedSvg = svgEl.cloneNode(true) as SVGSVGElement;

  const rawXml = new XMLSerializer().serializeToString(clonedSvg);
  return bakeThemeIntoSvgString(rawXml, {
    ...options,
    theme: activeTheme,
    quadrantCode: quad,
  });
}

export async function downloadSvgAsPng(
  svgElementOrSelector: SVGSVGElement | string,
  filename: string = "cognitive-avatar.png",
  dimension: number = 1024,
  options: Pick<SvgExportOptions, "theme"> = {}
): Promise<boolean> {
  try {
    const svgEl = resolveSvgElement(svgElementOrSelector);
    if (!svgEl) return false;

    const { width, height } = computeExportDimensions(
      svgEl.getAttribute("viewBox"),
      dimension
    );

    const svgXml = serializeStandaloneSvg(svgEl, {
      theme: options.theme,
      width,
      height,
    });

    return await withSvgBlobUrl(svgXml, async (blobUrl) => {
      const img = new Image();
      img.crossOrigin = "anonymous";

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = (e) => reject(e);
        img.src = blobUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);

      const pngUrl = canvas.toDataURL("image/png");
      const targetName = filename.endsWith(".png") ? filename : `${filename}.png`;
      triggerDownload(pngUrl, targetName);
      return true;
    });
  } catch (err) {
    console.error("Failed to export avatar PNG:", err);
    return false;
  }
}

export function downloadSvgSource(
  svgElementOrSelector: SVGSVGElement | string,
  filename: string = "cognitive-avatar.svg",
  options: Pick<SvgExportOptions, "theme"> = {}
): boolean {
  try {
    const svgEl = resolveSvgElement(svgElementOrSelector);
    if (!svgEl) return false;

    const svgXml = serializeStandaloneSvg(svgEl, { theme: options.theme });
    const svgBlob = new Blob([svgXml], { type: "image/svg+xml;charset=utf-8" });
    const blobUrl = URL.createObjectURL(svgBlob);
    try {
      const targetName = filename.endsWith(".svg") ? filename : `${filename}.svg`;
      triggerDownload(blobUrl, targetName);
      return true;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  } catch (err) {
    console.error("Failed to export avatar SVG:", err);
    return false;
  }
}
